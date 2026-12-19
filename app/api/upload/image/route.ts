import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
} from "@/lib/api/upstreamProxy";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";
import { proxyDeleteUploadAsset } from "@/lib/api/uploadProxy";
import { toUserFriendlyErrorMessage } from "@/lib/http/handleAxiosError";
import { isRecord, slugify } from "@/lib/utils/extract";

const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const UPLOAD_TIMEOUT_MS = 30000;

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
};

function stripContentType(headers: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== "content-type") {
      next[key] = value;
    }
  }
  return next;
}

function sanitizeUploadFileName(rawName: string): string {
  const trimmed = (rawName || "").trim();
  const dotIdx = trimmed.lastIndexOf(".");
  const rawBase = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  const rawExt = dotIdx > 0 ? trimmed.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  const safeBase = slugify(rawBase) || `image-${Date.now()}`;
  const safeExt = rawExt || "png";
  return `${safeBase}.${safeExt}`;
}

function resolveFileMimeType(rawType: string, fileName: string): string {
  const trimmed = (rawType || "").trim().toLowerCase();
  if (trimmed && trimmed !== "application/octet-stream") {
    return trimmed;
  }
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  return EXT_TO_MIME[ext] || "image/png";
}

async function parseUpstreamResponse(res: Response): Promise<unknown> {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }
  const text = await res.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function extractRawUpstreamMessage(payload: unknown, status: number): string {
  if (isRecord(payload)) {
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message.trim();
    }
    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error.trim();
    }
    if (isRecord(payload.error) && typeof payload.error.message === "string") {
      return payload.error.message.trim();
    }
  }
  return `HTTP ${status}`;
}

function isUnexpectedFieldError(payload: unknown): boolean {
  const raw = extractRawUpstreamMessage(payload, 400).toLowerCase();
  return (
    raw.includes("unexpected field") ||
    raw.includes("limit_unexpected_file") ||
    raw.includes("multererror")
  );
}

export async function GET(): Promise<Response> {
  return NextResponse.json({
    endpoint: "/api/upload/image?file",
    method: "POST",
    contentType: "multipart/form-data",
    field: "file",
    upstream: `${getUpstreamBaseUrl()}/v1/api/upload/image?file`,
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    let incomingFormData: FormData;
    try {
      incomingFormData = await req.formData();
    } catch {
      return NextResponse.json(
        { message: "Dữ liệu tải lên không hợp lệ. Vui lòng gửi dạng multipart/form-data." },
        { status: 400 },
      );
    }

    let uploadedFile: File | null = null;
    const directFile = incomingFormData.get("file");
    if (directFile instanceof File && directFile.size > 0) {
      uploadedFile = directFile;
    } else {
      for (const [, value] of incomingFormData.entries()) {
        if (value instanceof File && value.size > 0) {
          uploadedFile = value;
          break;
        }
      }
    }

    if (!uploadedFile) {
      return NextResponse.json(
        { message: "Vui lòng chọn tệp hình ảnh để tải lên." },
        { status: 400 },
      );
    }

    if (uploadedFile.size > MAX_UPLOAD_SIZE_BYTES) {
      return NextResponse.json(
        { message: "Dung lượng tệp vượt quá giới hạn 10MB." },
        { status: 413 },
      );
    }

    const fileBuffer = await uploadedFile.arrayBuffer();
    const safeFileName = sanitizeUploadFileName(uploadedFile.name || "upload.png");
    const fileType = resolveFileMimeType(uploadedFile.type || "", safeFileName);

    const extraFields: Array<[string, string]> = [];
    for (const [key, value] of incomingFormData.entries()) {
      if (typeof value === "string" && key !== "file") {
        extraFields.push([key, value]);
      }
    }

    const buildForwardFormData = (
      fieldName = "file",
      includeExtraFields = true,
    ): FormData => {
      const fd = new FormData();
      const blob = new Blob([fileBuffer], { type: fileType });
      fd.append(fieldName, blob, safeFileName);
      if (includeExtraFields) {
        for (const [key, value] of extraFields) {
          if (key !== fieldName) {
            fd.append(key, value);
          }
        }
      }
      return fd;
    };

    const { search } = new URL(req.url);
    const primaryUpstreamUrl = `${upstreamBase}/v1/api/upload/image${search || "?file"}`;
    const cleanUpstreamUrl = `${upstreamBase}/v1/api/upload/image`;

    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, {
        includeContentType: false,
        includeDefaultClientId: false,
      });

    const apiKeyOnlyHeaders: Record<string, string> = {
      [REQUEST_HEADER_API_KEY]: apiKey,
    };

    const executeSingleAttempt = async (
      targetUrl: string,
      headersToUse: Record<string, string>,
      fieldName = "file",
      includeExtraFields = true,
    ) => {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: stripContentType(headersToUse),
        body: buildForwardFormData(fieldName, includeExtraFields),
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      const payload = await parseUpstreamResponse(res);
      return { res, payload };
    };

    const executeWithBodyFallbacks = async (headersToUse: Record<string, string>) => {
      let attempt = await executeSingleAttempt(primaryUpstreamUrl, headersToUse, "file", true);
      if (attempt.res.ok) return attempt;

      // If extra fields (e.g. folderName) caused 400/500, retry with file only
      if (
        extraFields.length > 0 &&
        (attempt.res.status === 400 || attempt.res.status === 500)
      ) {
        const fileOnlyAttempt = await executeSingleAttempt(
          primaryUpstreamUrl,
          headersToUse,
          "file",
          false,
        );
        if (fileOnlyAttempt.res.ok) return fileOnlyAttempt;
        attempt = fileOnlyAttempt;
      }

      // If Multer complained about unexpected field name, retry with "image"
      if (
        (attempt.res.status === 400 || attempt.res.status === 500) &&
        isUnexpectedFieldError(attempt.payload)
      ) {
        const imageFieldAttempt = await executeSingleAttempt(
          cleanUpstreamUrl,
          headersToUse,
          "image",
          false,
        );
        if (imageFieldAttempt.res.ok) return imageFieldAttempt;
      }

      // If query string ?file caused 400/404, try clean path without query
      if (
        primaryUpstreamUrl !== cleanUpstreamUrl &&
        (attempt.res.status === 400 || attempt.res.status === 404)
      ) {
        const cleanUrlAttempt = await executeSingleAttempt(
          cleanUpstreamUrl,
          headersToUse,
          "file",
          false,
        );
        if (cleanUrlAttempt.res.ok) return cleanUrlAttempt;
      }

      return attempt;
    };

    // 1. Primary attempt (user headers if logged in, otherwise api-key only)
    const primaryHeaders = cleanAuthorization ? initialHeaders : apiKeyOnlyHeaders;
    let attempt = await executeWithBodyFallbacks(primaryHeaders);

    // 2. Header fallback chain if primary attempt failed
    if (!attempt.res.ok) {
      const retryHeaderVariants: Array<Record<string, string>> = [];

      if (cleanAuthorization) {
        // Try public (x-api-key only, no authorization/x-client-id)
        retryHeaderVariants.push(apiKeyOnlyHeaders);
        // Try Bearer token variant
        retryHeaderVariants.push({
          ...initialHeaders,
          authorization: `Bearer ${cleanAuthorization}`,
        });
      }

      const status = attempt.res.status;
      if (status === 401 || status === 403 || status === 404 || status === 500 || !cleanAuthorization) {
        const adminAuth = await getUpstreamAdminAuth(status === 401 || status === 403);
        if (adminAuth) {
          const adminHeaders = stripContentType(buildAdminHeaders(apiKey, adminAuth));
          retryHeaderVariants.push(adminHeaders, {
            ...adminHeaders,
            authorization: `Bearer ${adminAuth.accessToken}`,
          });
        }
      }

      for (const headersToTry of retryHeaderVariants) {
        try {
          const retryAttempt = await executeWithBodyFallbacks(headersToTry);
          if (retryAttempt.res.ok) {
            attempt = retryAttempt;
            break;
          }
        } catch {
          // Continue trying next header variant
        }
      }
    }

    if (!attempt.res.ok) {
      const rawMessage = extractRawUpstreamMessage(attempt.payload, attempt.res.status);
      return NextResponse.json(
        {
          message: toUserFriendlyErrorMessage(rawMessage, attempt.res.status),
          rawMessage,
          upstreamStatus: attempt.res.status,
          upstreamPath: "/v1/api/upload/image?file",
          errors:
            isRecord(attempt.payload) && attempt.payload.errors
              ? attempt.payload.errors
              : {
                  upstreamPath: "/v1/api/upload/image?file",
                  upstreamStatus: attempt.res.status,
                  rawMessage,
                },
        },
        { status: attempt.res.status },
      );
    }

    return NextResponse.json(attempt.payload ?? { status: 200, message: "Upload thành công" });
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

export async function DELETE(req: Request): Promise<Response> {
  return proxyDeleteUploadAsset(req, "/v1/api/upload/image");
}
