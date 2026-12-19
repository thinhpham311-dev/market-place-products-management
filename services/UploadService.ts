import ApiService from "./ApiService";
import { getApiKeyHeaders } from "./BaseService";
import { getApiErrorMessage } from "@/lib/http/handleAxiosError";
import { getHttpErrorStatus, isRecord } from "@/lib/utils/extract";

export const UPLOAD_IMAGE_ENDPOINT = "/upload/image?file";
export const UPLOAD_IMAGE_THUMB_ENDPOINT = "/upload/image/thumb";
export const UPLOAD_IMAGE_THUMB_LIST_ENDPOINT = "/upload/image/thumb-list";
export const UPLOAD_IMAGE_CLOUDINARY_LINK_ENDPOINT = "/upload/image/cloundary";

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
  /** Use SUPER_ADMIN endpoint (/upload/image?file) instead of all-role /upload/image/thumb */
  preferAdminEndpoint?: boolean;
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
  "images",
  "file",
  "files",
  "upload",
  "uploads",
  "asset",
  "assets",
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

function deepScanAnyHttpUrl(
  node: unknown,
  depth = 0,
  visited = new WeakSet<object>(),
): string | null {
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
  const imageUrl =
    findUrlByKeys(payload, IMAGE_URL_KEYS) || deepScanAnyHttpUrl(payload);
  const thumbUrl = findUrlByKeys(payload, THUMB_URL_KEYS);
  return {
    imageUrl,
    thumbUrl: thumbUrl || imageUrl,
  };
}

/**
 * Extracts all uploaded image entries from a multi-file upload response
 * (e.g. POST /v1/api/upload/image/thumb-list).
 */
export function extractUploadedImageList(payload: unknown): UploadedImageResult[] {
  const results: UploadedImageResult[] = [];
  const seenUrls = new Set<string>();

  const pushIfValid = (item: unknown) => {
    const { imageUrl, thumbUrl } = extractUploadedImageUrls(item);
    if (imageUrl && !seenUrls.has(imageUrl)) {
      seenUrls.add(imageUrl);
      results.push({
        imageUrl,
        thumbUrl: thumbUrl || imageUrl,
        raw: item,
      });
    }
  };

  const inspect = (node: unknown, depth = 0) => {
    if (depth > 4 || node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        pushIfValid(item);
      }
      return;
    }
    if (!isRecord(node)) {
      pushIfValid(node);
      return;
    }

    for (const key of [
      "metadata",
      "data",
      "result",
      "images",
      "files",
      "uploads",
      "assets",
      "items",
      "list",
    ] as const) {
      if (key in node && node[key] !== undefined && node[key] !== null) {
        if (Array.isArray(node[key])) {
          inspect(node[key], depth + 1);
          if (results.length > 0) return;
        } else if (isRecord(node[key])) {
          inspect(node[key], depth + 1);
          if (results.length > 0) return;
        }
      }
    }

    if (results.length === 0) {
      pushIfValid(node);
    }
  };

  inspect(payload);
  return results;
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
      (errorsObj &&
        typeof errorsObj.rawMessage === "string" &&
        errorsObj.rawMessage.trim()) ||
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

/**
 * Upload an image from a remote HTTP(S) URL to Cloudinary.
 * Uses `POST /v1/api/upload/image/cloundary` — available to ALL roles.
 */
export async function apiUploadImageFromUrl(
  url: string,
  options: { folderName?: string; signal?: AbortSignal } = {},
): Promise<UploadedImageResult> {
  const trimmedUrl = url.trim();
  if (
    !trimmedUrl ||
    (!trimmedUrl.startsWith("http://") && !trimmedUrl.startsWith("https://"))
  ) {
    throw new Error("Vui lòng nhập đường dẫn hình ảnh (http/https) hợp lệ.");
  }

  const response = await ApiService.fetchData<Record<string, unknown>>({
    url: UPLOAD_IMAGE_CLOUDINARY_LINK_ENDPOINT,
    method: "post",
    data: {
      url: trimmedUrl,
      ...(options.folderName?.trim()
        ? { folderName: options.folderName.trim() }
        : {}),
    },
    headers: getApiKeyHeaders(),
    signal: options.signal,
  });

  const { imageUrl, thumbUrl } = extractUploadedImageUrls(response.data);
  if (!imageUrl) {
    throw new Error(
      "Không nhận được đường dẫn Cloudinary sau khi tải ảnh từ URL.",
    );
  }

  return {
    imageUrl,
    thumbUrl: thumbUrl || imageUrl,
    raw: response.data,
  };
}

/**
 * Upload a single image file via `POST /v1/api/upload/image/thumb` (field `file`).
 * Available to ALL roles.
 */
export async function apiUploadImageThumb(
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

  const endpoint = options.preferAdminEndpoint
    ? UPLOAD_IMAGE_ENDPOINT
    : UPLOAD_IMAGE_THUMB_ENDPOINT;

  const sendUpload = async (targetUrl: string) => {
    return ApiService.fetchData<Record<string, unknown>>({
      url: targetUrl,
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
  };

  let response;
  try {
    response = await sendUpload(endpoint);
  } catch (err: unknown) {
    const status = getHttpErrorStatus(err);
    // Fallback to /upload/image?file only if /image/thumb route is unavailable
    if (
      endpoint === UPLOAD_IMAGE_THUMB_ENDPOINT &&
      (status === 404 || status === 405)
    ) {
      response = await sendUpload(UPLOAD_IMAGE_ENDPOINT);
    } else {
      throw err;
    }
  }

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

/**
 * Default single-file upload helper (uses `/upload/image/thumb`, accessible to all roles).
 */
export async function apiUploadImage(
  file: File,
  options: UploadImageOptions = {},
): Promise<UploadedImageResult> {
  return apiUploadImageThumb(file, options);
}

/**
 * Upload multiple image files in a single request via
 * `POST /v1/api/upload/image/thumb-list` (field `files`).
 * Available to ALL roles.
 */
export async function apiUploadImageThumbList(
  files: File[],
  options: {
    folderName?: string;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<UploadedImageResult[]> {
  if (files.length === 0) return [];

  const formData = new FormData();
  for (const file of files) {
    const validationError = validateImageFile(file);
    if (validationError) {
      throw new Error(validationError);
    }
    formData.append("files", file);
  }
  if (options.folderName?.trim()) {
    formData.append("folderName", options.folderName.trim());
  }

  const response = await ApiService.fetchData<Record<string, unknown>>({
    url: UPLOAD_IMAGE_THUMB_LIST_ENDPOINT,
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

  const list = extractUploadedImageList(response.data);
  if (list.length === 0) {
    throw new Error(
      "Không nhận được danh sách đường dẫn hình ảnh từ /v1/api/upload/image/thumb-list.",
    );
  }

  options.onProgress?.(100);
  return list;
}

/**
 * Batch upload helper: validates each file, uses `/upload/image/thumb-list` for multi-file
 * uploads (available to all roles), and falls back to per-file `/upload/image/thumb` if needed.
 */
export async function apiUploadImages(
  files: File[],
  options: {
    folderName?: string;
    onProgress?: (completed: number, total: number) => void;
    preferAdminEndpoint?: boolean;
  } = {},
): Promise<BatchUploadImagesResult> {
  const uploaded: UploadedImageResult[] = [];
  const errors: Array<{ fileName: string; message: string }> = [];
  const validFiles: File[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const validationError = validateImageFile(file);
    if (validationError) {
      errors.push({
        fileName: file.name || `Tệp #${i + 1}`,
        message: validationError,
      });
    } else {
      validFiles.push(file);
    }
  }

  const total = files.length;
  if (validFiles.length === 0) {
    return { uploaded, errors };
  }

  // Use single-request multi-file endpoint (/v1/api/upload/image/thumb-list) when uploading > 1 file
  if (!options.preferAdminEndpoint && validFiles.length > 1) {
    try {
      const batchUploaded = await apiUploadImageThumbList(validFiles, {
        folderName: options.folderName,
        onProgress: (pct) => {
          const approxDone = Math.max(
            1,
            Math.min(validFiles.length, Math.round((pct / 100) * validFiles.length)),
          );
          options.onProgress?.(approxDone, total);
        },
      });
      uploaded.push(...batchUploaded);
      options.onProgress?.(total, total);
      return { uploaded, errors };
    } catch {
      // Gracefully fall back to per-file /upload/image/thumb upload so partial success is preserved
    }
  }

  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i];
    try {
      const result = await apiUploadImageThumb(file, {
        folderName: options.folderName,
        preferAdminEndpoint: options.preferAdminEndpoint,
      });
      uploaded.push(result);
    } catch (err: unknown) {
      errors.push({
        fileName: file.name || `Tệp #${i + 1}`,
        message: getUploadErrorMessage(err, "Tải lên hình ảnh thất bại."),
      });
    } finally {
      options.onProgress?.(errors.length + uploaded.length, total);
    }
  }

  return { uploaded, errors };
}
