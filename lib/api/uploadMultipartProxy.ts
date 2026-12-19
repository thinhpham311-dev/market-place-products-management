import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";
import { handleAxiosError, toUserFriendlyErrorMessage } from "@/lib/http/handleAxiosError";
import { getHttpErrorStatus, isRecord, slugify } from "@/lib/utils/extract";

const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10MB per file
const UPLOAD_TIMEOUT_MS = 35000;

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
  const rawExt =
    dotIdx > 0
      ? trimmed.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, "")
      : "";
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

interface BufferedUploadFile {
  buffer: ArrayBuffer;
  fileName: string;
  mimeType: string;
}

/**
 * Shared multipart upload proxy supporting single-file (`file`) and multi-file (`files`)
 * endpoints accessible to all authenticated roles (e.g. /v1/api/upload/image/thumb
 * and /v1/api/upload/image/thumb-list).
 */
export async function proxyMultipartUpload(options: {
  req: Request;
  upstreamPath: string;
  fieldName: "file" | "files";
  multiple: boolean;
  fallbackFieldNames?: string[];
}): Promise<Response> {
  const { req, upstreamPath, fieldName, multiple, fallbackFieldNames = [] } = options;

  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    let incomingFormData: FormData;
    try {
      incomingFormData = await req.formData();
    } catch {
      return NextResponse.json(
        {
          message:
            "Dữ liệu tải lên không hợp lệ. Vui lòng gửi dạng multipart/form-data.",
        },
        { status: 400 },
      );
    }

    const collectedFiles: File[] = [];
    const directEntries = incomingFormData.getAll(fieldName);
    for (const entry of directEntries) {
      if (entry instanceof File && entry.size > 0) {
        collectedFiles.push(entry);
      }
    }

    if (collectedFiles.length === 0) {
      for (const [, value] of incomingFormData.entries()) {
        if (value instanceof File && value.size > 0) {
          collectedFiles.push(value);
          if (!multiple) break;
        }
      }
    }

    if (collectedFiles.length === 0) {
      return NextResponse.json(
        { message: "Vui lòng chọn ít nhất một tệp hình ảnh để tải lên." },
        { status: 400 },
      );
    }

    const filesToSend = multiple ? collectedFiles : [collectedFiles[0]];

    for (const file of filesToSend) {
      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
        return NextResponse.json(
          { message: `Tệp "${file.name}" vượt quá giới hạn dung lượng 10MB.` },
          { status: 413 },
        );
      }
    }

    const bufferedFiles: BufferedUploadFile[] = await Promise.all(
      filesToSend.map(async (file) => {
        const safeFileName = sanitizeUploadFileName(file.name || "upload.png");
        return {
          buffer: await file.arrayBuffer(),
          fileName: safeFileName,
          mimeType: resolveFileMimeType(file.type || "", safeFileName),
        };
      }),
    );

    const extraFields: Array<[string, string]> = [];
    for (const [key, value] of incomingFormData.entries()) {
      if (typeof value === "string" && key !== "file" && key !== "files") {
        extraFields.push([key, value]);
      }
    }

    const buildForwardFormData = (
      targetFieldName: string,
      includeExtraFields: boolean,
    ): FormData => {
      const fd = new FormData();
      for (const item of bufferedFiles) {
        const blob = new Blob([item.buffer], { type: item.mimeType });
        fd.append(targetFieldName, blob, item.fileName);
      }
      if (includeExtraFields) {
        for (const [key, value] of extraFields) {
          if (key !== targetFieldName) {
            fd.append(key, value);
          }
        }
      }
      return fd;
    };

    const targetUrl = `${upstreamBase}${upstreamPath}`;
    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, {
        includeContentType: false,
        includeDefaultClientId: false,
      });

    const apiKeyOnlyHeaders: Record<string, string> = {
      [REQUEST_HEADER_API_KEY]: apiKey,
    };

    const sendOnce = async (
      headersToUse: Record<string, string>,
      targetFieldName: string,
      includeExtraFields: boolean,
    ) => {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: stripContentType(headersToUse),
        body: buildForwardFormData(targetFieldName, includeExtraFields),
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      const payload = await parseUpstreamResponse(res);
      return { res, payload };
    };

    const executeWithFieldFallbacks = async (
      headersToUse: Record<string, string>,
    ) => {
      let attempt = await sendOnce(headersToUse, fieldName, true);
      if (attempt.res.ok) return attempt;

      if (
        extraFields.length > 0 &&
        (attempt.res.status === 400 || attempt.res.status === 500)
      ) {
        const noExtra = await sendOnce(headersToUse, fieldName, false);
        if (noExtra.res.ok) return noExtra;
        attempt = noExtra;
      }

      if (attempt.res.status === 400 || attempt.res.status === 500) {
        for (const altField of fallbackFieldNames) {
          const altAttempt = await sendOnce(headersToUse, altField, false);
          if (altAttempt.res.ok) return altAttempt;
        }
      }

      return attempt;
    };

    const primaryHeaders = cleanAuthorization ? initialHeaders : apiKeyOnlyHeaders;
    let attempt = await executeWithFieldFallbacks(primaryHeaders);

    if (!attempt.res.ok) {
      const retryHeaderVariants: Array<Record<string, string>> = [];
      if (cleanAuthorization) {
        retryHeaderVariants.push(apiKeyOnlyHeaders);
        retryHeaderVariants.push({
          ...initialHeaders,
          authorization: `Bearer ${cleanAuthorization}`,
        });
      }

      const status = attempt.res.status;
      if (
        status === 401 ||
        status === 403 ||
        status === 500 ||
        !cleanAuthorization
      ) {
        const adminAuth = await getUpstreamAdminAuth(
          status === 401 || status === 403,
        );
        if (adminAuth) {
          const adminHeaders = stripContentType(
            buildAdminHeaders(apiKey, adminAuth),
          );
          retryHeaderVariants.push(adminHeaders, {
            ...adminHeaders,
            authorization: `Bearer ${adminAuth.accessToken}`,
          });
        }
      }

      for (const headersToTry of retryHeaderVariants) {
        try {
          const retryAttempt = await executeWithFieldFallbacks(headersToTry);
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
      const rawMessage = extractRawUpstreamMessage(
        attempt.payload,
        attempt.res.status,
      );
      return NextResponse.json(
        {
          message: toUserFriendlyErrorMessage(rawMessage, attempt.res.status),
          rawMessage,
          upstreamStatus: attempt.res.status,
          upstreamPath,
          errors:
            isRecord(attempt.payload) && attempt.payload.errors
              ? attempt.payload.errors
              : {
                  upstreamPath,
                  upstreamStatus: attempt.res.status,
                  rawMessage,
                },
        },
        { status: attempt.res.status },
      );
    }

    return NextResponse.json(
      attempt.payload ?? { status: 200, message: "Upload thành công" },
    );
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

/**
 * Proxy for `POST /v1/api/upload/image/cloundary` (upload image from remote URL link).
 * Accessible to all roles. Handles Joi `uploadLinkImageValidation` field-name variations.
 */
export async function proxyUploadImageByLink(req: Request): Promise<Response> {
  const upstreamPath = "/v1/api/upload/image/cloundary";

  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const body = await safeParseJsonBody(req);
    const rawUrl = String(
      body.url ?? body.imageUrl ?? body.image_url ?? body.link ?? body.image ?? "",
    ).trim();

    if (
      !rawUrl ||
      (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://"))
    ) {
      return NextResponse.json(
        { message: "Vui lòng nhập đường dẫn hình ảnh (http/https) hợp lệ." },
        { status: 400 },
      );
    }

    const folderName =
      typeof body.folderName === "string" && body.folderName.trim()
        ? body.folderName.trim()
        : typeof body.folder === "string" && body.folder.trim()
          ? body.folder.trim()
          : undefined;

    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, { includeDefaultClientId: false });

    const apiKeyOnlyHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      [REQUEST_HEADER_API_KEY]: apiKey,
    };

    const upstreamUrl = `${upstreamBase}${upstreamPath}`;

    // Try exact incoming body first (if it already has explicit fields), then common link-validation schemas
    const payloadVariants: Record<string, unknown>[] = [
      ...(folderName ? [{ url: rawUrl, folderName }] : []),
      { url: rawUrl },
      ...(folderName ? [{ imageUrl: rawUrl, folderName }] : []),
      { imageUrl: rawUrl },
      { image_url: rawUrl },
      { link: rawUrl },
      { image: rawUrl },
    ];

    const headerVariants: Array<Record<string, string>> = cleanAuthorization
      ? [
          initialHeaders,
          apiKeyOnlyHeaders,
          { ...initialHeaders, authorization: `Bearer ${cleanAuthorization}` },
        ]
      : [apiKeyOnlyHeaders];

    let lastError: unknown = null;
    let sawAuthError = false;

    const tryPayloadsWithHeaders = async (
      headersToUse: Record<string, string>,
    ): Promise<unknown | null> => {
      for (const payload of payloadVariants) {
        try {
          const { data } = await axios.post(upstreamUrl, payload, {
            headers: headersToUse,
            timeout: UPLOAD_TIMEOUT_MS,
          });
          return data;
        } catch (err: unknown) {
          lastError = err;
          const status = getHttpErrorStatus(err);
          if (status === 401 || status === 403) {
            sawAuthError = true;
            return null;
          }
          if (status === 400 || status === 422) {
            // Try next schema key variant for Joi validation
            continue;
          }
          return null;
        }
      }
      return null;
    };

    for (const headersToTry of headerVariants) {
      const data = await tryPayloadsWithHeaders(headersToTry);
      if (data !== null) {
        return NextResponse.json(data);
      }
    }

    if (sawAuthError || !cleanAuthorization) {
      const adminAuth = await getUpstreamAdminAuth(sawAuthError);
      if (adminAuth) {
        const adminHeaders = buildAdminHeaders(apiKey, adminAuth);
        for (const hdrs of [
          adminHeaders,
          { ...adminHeaders, authorization: `Bearer ${adminAuth.accessToken}` },
        ]) {
          const data = await tryPayloadsWithHeaders(hdrs);
          if (data !== null) {
            return NextResponse.json(data);
          }
        }
      }
    }

    const normalized = handleAxiosError(lastError);
    return NextResponse.json(
      {
        message: normalized.message,
        upstreamPath,
        errors: normalized.errors,
      },
      { status: normalized.status },
    );
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
