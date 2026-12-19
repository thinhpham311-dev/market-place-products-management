import ApiService from "./ApiService";
import { getApiKeyHeaders } from "./BaseService";
import { getApiErrorMessage } from "@/lib/http/handleAxiosError";
import { isRecord } from "@/lib/utils/extract";

export const UPLOAD_IMAGE_ENDPOINT = "/upload/image?file";
export const MAX_IMAGE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
export const ACCEPTED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml",
] as const;

export interface UploadedImageResult {
  imageUrl: string;
  thumbUrl: string;
  raw: unknown;
}

export interface UploadImageOptions {
  folderName?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface BatchUploadImagesResult {
  uploaded: UploadedImageResult[];
  errors: Array<{ fileName: string; message: string }>;
}

const IMAGE_URL_KEYS = [
  "secure_url",
  "secureUrl",
  "image_url",
  "imageUrl",
  "img_url",
  "imgUrl",
  "asset_url",
  "assetUrl",
  "cloudinary_url",
  "cloudinaryUrl",
  "url",
  "file_url",
  "fileUrl",
  "location",
  "link",
  "path",
  "src",
  "thumb_url",
  "thumbUrl",
] as const;

const THUMB_URL_KEYS = [
  "thumb_url",
  "thumbUrl",
  "thumbnail_url",
  "thumbnail",
] as const;

const NESTED_CONTAINER_KEYS = [
  "metadata",
  "data",
  "result",
  "payload",
  "image",
  "file",
  "upload",
  "asset",
  "cloudinary",
] as const;

function isLikelyImageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:image/")
  );
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://");
}

function findUrlByKeys(
  node: unknown,
  keys: readonly string[],
  depth = 0,
): string | null {
  if (depth > 5 || node === null || node === undefined) return null;

  if (isLikelyImageUrl(node)) {
    return node.trim();
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findUrlByKeys(item, keys, depth + 1);
      if (found) return found;
    }
    return null;
  }

  if (!isRecord(node)) return null;

  for (const key of keys) {
    const val = node[key];
    if (isLikelyImageUrl(val)) {
      return val.trim();
    }
  }

  for (const containerKey of NESTED_CONTAINER_KEYS) {
    if (containerKey in node) {
      const found = findUrlByKeys(node[containerKey], keys, depth + 1);
      if (found) return found;
    }
  }

  return null;
}

/**
 * Deep fallback scan: finds any HTTP(S) URL anywhere in the response object,
 * prioritizing Cloudinary URLs first.
 */
function deepScanAnyHttpUrl(node: unknown, depth = 0, visited = new WeakSet<object>()): string | null {
  if (depth > 6 || node === null || node === undefined) return null;

  if (isHttpUrl(node)) {
    return node.trim();
  }

  if (Array.isArray(node)) {
    let fallback: string | null = null;
    for (const item of node) {
      const found = deepScanAnyHttpUrl(item, depth + 1, visited);
      if (found) {
        if (found.includes("cloudinary.com")) return found;
        if (!fallback) fallback = found;
      }
    }
    return fallback;
  }

  if (!isRecord(node)) return null;
  if (visited.has(node)) return null;
  visited.add(node);

  let fallback: string | null = null;
  for (const val of Object.values(node)) {
    const found = deepScanAnyHttpUrl(val, depth + 1, visited);
    if (found) {
      if (found.includes("cloudinary.com")) return found;
      if (!fallback) fallback = found;
    }
  }
  return fallback;
}

export function extractUploadedImageUrls(payload: unknown): {
  imageUrl: string | null;
  thumbUrl: string | null;
} {
  const imageUrl = findUrlByKeys(payload, IMAGE_URL_KEYS) || deepScanAnyHttpUrl(payload);
  const thumbUrl = findUrlByKeys(payload, THUMB_URL_KEYS);
  return {
    imageUrl,
    thumbUrl: thumbUrl || imageUrl,
  };
}

export function getUploadErrorMessage(
  error: unknown,
  fallback = "Không thể tải ảnh lên. Vui lòng thử lại.",
): string {
  if (isRecord(error)) {
    const errorsObj = isRecord(error.errors) ? error.errors : null;
    const status =
      (errorsObj && typeof errorsObj.upstreamStatus === "number"
        ? errorsObj.upstreamStatus
        : undefined) ??
      (typeof error.status === "number" ? error.status : undefined);
    const rawMsg =
      (errorsObj && typeof errorsObj.rawMessage === "string" && errorsObj.rawMessage.trim()) ||
      (typeof error.message === "string" && error.message.trim()) ||
      "";
    if (rawMsg) {
      return status && !rawMsg.includes(String(status))
        ? `[HTTP ${status}] ${rawMsg}`
        : rawMsg;
    }
  }
  return getApiErrorMessage(error, fallback);
}

export function validateImageFile(
  file: File,
  maxSizeBytes: number = MAX_IMAGE_FILE_SIZE_BYTES,
): string | null {
  if (!file) {
    return "Vui lòng chọn tệp hình ảnh.";
  }

  const isImageType =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(file.name);

  if (!isImageType) {
    return `Tệp "${file.name}" không phải là định dạng hình ảnh hợp lệ (PNG, JPG, WEBP, GIF).`;
  }

  if (file.size <= 0) {
    return `Tệp "${file.name}" bị rỗng.`;
  }

  if (file.size > maxSizeBytes) {
    const maxMb = Math.round((maxSizeBytes / (1024 * 1024)) * 10) / 10;
    return `Tệp "${file.name}" vượt quá dung lượng tối đa ${maxMb}MB.`;
  }

  return null;
}

export async function apiUploadImage(
  file: File,
  options: UploadImageOptions = {},
): Promise<UploadedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const formData = new FormData();
  formData.append("file", file);
  if (options.folderName?.trim()) {
    formData.append("folderName", options.folderName.trim());
  }

  const response = await ApiService.fetchData<Record<string, unknown>>({
    url: UPLOAD_IMAGE_ENDPOINT,
    method: "post",
    data: formData,
    headers: getApiKeyHeaders(),
    signal: options.signal,
    onUploadProgress: (progressEvent) => {
      if (!options.onProgress) return;
      if (progressEvent.total && progressEvent.total > 0) {
        const percent = Math.min(
          99,
          Math.round((progressEvent.loaded * 100) / progressEvent.total),
        );
        options.onProgress(percent);
      }
    },
  });

  const { imageUrl, thumbUrl } = extractUploadedImageUrls(response.data);
  if (!imageUrl) {
    throw new Error(
      "Không nhận được đường dẫn hình ảnh từ máy chủ sau khi tải lên.",
    );
  }

  options.onProgress?.(100);

  return {
    imageUrl,
    thumbUrl: thumbUrl || imageUrl,
    raw: response.data,
  };
}

export async function apiUploadImages(
  files: File[],
  options: {
    folderName?: string;
    onProgress?: (completed: number, total: number) => void;
  } = {},
): Promise<BatchUploadImagesResult> {
  const uploaded: UploadedImageResult[] = [];
  const errors: Array<{ fileName: string; message: string }> = [];
  const total = files.length;

  for (let i = 0; i < total; i++) {
    const file = files[i];
    try {
      const result = await apiUploadImage(file, {
        folderName: options.folderName,
      });
      uploaded.push(result);
    } catch (err: unknown) {
      errors.push({
        fileName: file.name || `Tệp #${i + 1}`,
        message: getUploadErrorMessage(err, "Tải lên hình ảnh thất bại."),
      });
    } finally {
      options.onProgress?.(i + 1, total);
    }
  }

  return { uploaded, errors };
}
