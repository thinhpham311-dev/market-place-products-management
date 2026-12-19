import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  parseSearchParamsObject,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";
import { handleAxiosError } from "@/lib/http/handleAxiosError";
import { getHttpErrorStatus, isRecord } from "@/lib/utils/extract";

const UPSTREAM_TIMEOUT_MS = 15000;

async function tryGetOrPost(
  upstreamUrl: string,
  headers: Record<string, string>,
  params: Record<string, unknown>,
  preferPost: boolean,
): Promise<unknown> {
  const hasParams = Object.keys(params).length > 0;

  if (preferPost) {
    try {
      const { data } = await axios.post(upstreamUrl, params, {
        headers,
        ...(hasParams ? { params } : {}),
        timeout: UPSTREAM_TIMEOUT_MS,
      });
      return data;
    } catch (postErr: unknown) {
      const status = getHttpErrorStatus(postErr);
      if (status === 404 || status === 405) {
        const { data } = await axios.get(upstreamUrl, {
          headers,
          ...(hasParams ? { params } : {}),
          timeout: UPSTREAM_TIMEOUT_MS,
        });
        return data;
      }
      throw postErr;
    }
  }

  try {
    const { data } = await axios.get(upstreamUrl, {
      headers,
      ...(hasParams ? { params } : {}),
      timeout: UPSTREAM_TIMEOUT_MS,
    });
    return data;
  } catch (getErr: unknown) {
    const status = getHttpErrorStatus(getErr);
    if (status === 404 || status === 405) {
      try {
        const { data } = await axios.post(upstreamUrl, params, {
          headers,
          ...(hasParams ? { params } : {}),
          timeout: UPSTREAM_TIMEOUT_MS,
        });
        return data;
      } catch {
        throw getErr;
      }
    }
    throw getErr;
  }
}

function extractRawUpstreamDetail(error: unknown): {
  status: number;
  rawMessage: string;
} {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status || 500;
    const data = error.response?.data;
    const rawMsg =
      (isRecord(data) && typeof data.message === "string" && data.message.trim()) ||
      (isRecord(data) && typeof data.error === "string" && data.error.trim()) ||
      (typeof data === "string" && data.trim()) ||
      error.message ||
      `HTTP ${status}`;
    return { status, rawMessage: rawMsg };
  }
  if (error instanceof Error) {
    return { status: 500, rawMessage: error.message };
  }
  return { status: 500, rawMessage: "Unknown upstream error" };
}

export async function proxyUploadEndpoint(
  req: Request,
  upstreamPath: string,
  method: "GET" | "POST" = "GET",
): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const params =
      method === "POST"
        ? await safeParseJsonBody(req)
        : parseSearchParamsObject(req.url).queryObj;

    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, { includeDefaultClientId: false });

    const upstreamUrl = `${upstreamBase}${upstreamPath}`;
    const preferPost = method === "POST";
    const apiKeyOnlyHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      [REQUEST_HEADER_API_KEY]: apiKey,
    };

    let lastError: unknown = null;

    // 1. Primary attempt with incoming user headers (or api-key only if unauthenticated)
    const primaryHeaders = cleanAuthorization ? initialHeaders : apiKeyOnlyHeaders;
    try {
      const data = await tryGetOrPost(upstreamUrl, primaryHeaders, params, preferPost);
      return NextResponse.json(data);
    } catch (err: unknown) {
      lastError = err;
    }

    const firstStatus = getHttpErrorStatus(lastError);

    // 2. If params caused 400/500, retry once without query params using primary headers
    if (
      Object.keys(params).length > 0 &&
      (firstStatus === 400 || firstStatus === 500)
    ) {
      try {
        const data = await tryGetOrPost(upstreamUrl, primaryHeaders, {}, preferPost);
        return NextResponse.json(data);
      } catch (err: unknown) {
        lastError = err;
      }
    }

    // 3. Build fallback header variants (public api-key only, Bearer token, admin auth)
    const retryHeaderVariants: Array<Record<string, string>> = [];

    if (cleanAuthorization) {
      // Try public (x-api-key only, no authorization / x-client-id) first on auth/500 errors
      retryHeaderVariants.push(apiKeyOnlyHeaders);
      // Try Bearer prefix variant
      retryHeaderVariants.push({
        ...initialHeaders,
        authorization: `Bearer ${cleanAuthorization}`,
      });
    }

    const shouldTryAdmin =
      firstStatus === 401 ||
      firstStatus === 403 ||
      firstStatus === 404 ||
      firstStatus === 500 ||
      !cleanAuthorization;

    if (shouldTryAdmin) {
      const adminAuth = await getUpstreamAdminAuth(
        firstStatus === 401 || firstStatus === 403,
      );
      if (adminAuth) {
        const adminHeaders = buildAdminHeaders(apiKey, adminAuth);
        retryHeaderVariants.push(adminHeaders, {
          ...adminHeaders,
          authorization: `Bearer ${adminAuth.accessToken}`,
        });
      }
    }

    for (const headersToTry of retryHeaderVariants) {
      try {
        const data = await tryGetOrPost(upstreamUrl, headersToTry, params, preferPost);
        return NextResponse.json(data);
      } catch (retryErr: unknown) {
        lastError = retryErr;
        const retryStatus = getHttpErrorStatus(retryErr);
        if (
          Object.keys(params).length > 0 &&
          (retryStatus === 400 || retryStatus === 500)
        ) {
          try {
            const data = await tryGetOrPost(upstreamUrl, headersToTry, {}, preferPost);
            return NextResponse.json(data);
          } catch {
            // Continue to next header variant
          }
        }
      }
    }

    const normalized = handleAxiosError(lastError);
    const detail = extractRawUpstreamDetail(lastError);

    return NextResponse.json(
      {
        message: normalized.message,
        rawMessage: detail.rawMessage,
        upstreamPath,
        upstreamStatus: detail.status,
        errors: normalized.errors ?? {
          upstreamPath,
          upstreamStatus: detail.status,
          rawMessage: detail.rawMessage,
        },
      },
      { status: normalized.status },
    );
  } catch (error: unknown) {
    const normalized = handleAxiosError(error);
    const detail = extractRawUpstreamDetail(error);
    return NextResponse.json(
      {
        message: normalized.message,
        rawMessage: detail.rawMessage,
        upstreamPath,
        upstreamStatus: detail.status,
        errors: normalized.errors ?? {
          upstreamPath,
          upstreamStatus: detail.status,
          rawMessage: detail.rawMessage,
        },
      },
      { status: normalized.status },
    );
  }
}

function extractPublicIdFromUrl(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/(?:image|video|raw)\/upload\/(?:[^/]+\/)*v\d+\/(.+?)(?:\.[a-zA-Z0-9]{2,5})?(?:\?.*)?$/i);
  if (match?.[1]) return decodeURIComponent(match[1]);
  const noVersionMatch = trimmed.match(/\/(?:image|video|raw)\/upload\/(.+?)(?:\.[a-zA-Z0-9]{2,5})?(?:\?.*)?$/i);
  if (noVersionMatch?.[1]) return decodeURIComponent(noVersionMatch[1]);
  return trimmed;
}

function isUpstreamErrorBody(data: unknown): boolean {
  if (!isRecord(data)) return false;
  if (data.status === "error" || data.status === "fail") return true;
  const code = Number(
    data.code ??
      data.statusCode ??
      (typeof data.status === "number" ? data.status : 0),
  );
  return code >= 400;
}

export async function proxyDeleteUploadAsset(
  req: Request,
  upstreamPath = "/v1/api/upload/image",
): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { queryObj } = parseSearchParamsObject(req.url);
    const body = await safeParseJsonBody(req);

    const rawPublicId =
      body.public_id ??
      body.publicId ??
      queryObj.public_id ??
      queryObj.publicId ??
      body.id ??
      queryObj.id ??
      body.asset_id ??
      queryObj.asset_id ??
      "";
    const rawUrl =
      typeof body.url === "string"
        ? body.url
        : typeof body.secure_url === "string"
          ? body.secure_url
          : typeof queryObj.url === "string"
            ? queryObj.url
            : "";

    let publicId = String(rawPublicId || "").trim();
    if (!publicId && rawUrl) {
      publicId = extractPublicIdFromUrl(rawUrl);
    } else if (publicId.startsWith("http://") || publicId.startsWith("https://")) {
      publicId = extractPublicIdFromUrl(publicId);
    }

    if (!publicId) {
      return NextResponse.json(
        { message: "Thiếu public_id của hình ảnh cần xóa." },
        { status: 400 },
      );
    }

    const resourceType =
      typeof body.resource_type === "string" && body.resource_type.trim()
        ? body.resource_type.trim()
        : typeof queryObj.resource_type === "string" && queryObj.resource_type.trim()
          ? queryObj.resource_type.trim()
          : "image";

    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, { includeDefaultClientId: false });

    const apiKeyOnlyHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      [REQUEST_HEADER_API_KEY]: apiKey,
    };

    const upstreamUrl = `${upstreamBase}${upstreamPath}`;

    // Strict-schema-friendly payload/query variants against DELETE /v1/api/upload/image
    const requestVariants: Array<{
      params: Record<string, string>;
      data: Record<string, unknown>;
    }> = [
      {
        params: { public_id: publicId },
        data: { public_id: publicId },
      },
      {
        params: { publicId },
        data: { publicId },
      },
      {
        params: { public_id: publicId, resource_type: resourceType },
        data: { public_id: publicId, resource_type: resourceType },
      },
      ...(rawUrl
        ? [
            {
              params: { url: rawUrl },
              data: { url: rawUrl },
            },
          ]
        : []),
      {
        params: { public_id: publicId, publicId, resource_type: resourceType },
        data: {
          public_id: publicId,
          publicId,
          resource_type: resourceType,
          ...(rawUrl ? { url: rawUrl, secure_url: rawUrl } : {}),
        },
      },
    ];

    let lastError: unknown = null;
    let sawAuthError = false;

    const tryDeleteWithHeaders = async (
      headersToUse: Record<string, string>,
    ): Promise<unknown | null> => {
      for (const variant of requestVariants) {
        try {
          const { data } = await axios.delete(upstreamUrl, {
            params: variant.params,
            data: variant.data,
            headers: headersToUse,
            timeout: UPSTREAM_TIMEOUT_MS,
          });
          if (!isUpstreamErrorBody(data)) {
            return (
              data ?? {
                status: 200,
                message: "Xóa hình ảnh thành công",
                metadata: { public_id: publicId },
              }
            );
          }
          lastError = new Error(
            (isRecord(data) && typeof data.message === "string" && data.message) ||
              "Upstream returned error payload",
          );
        } catch (err: unknown) {
          lastError = err;
          const status = getHttpErrorStatus(err);
          if (status === 401 || status === 403) {
            sawAuthError = true;
            return null;
          }
          if (status === 400 || status === 422) {
            // Try next body/query key variant (e.g. public_id vs publicId vs url)
            continue;
          }
          return null;
        }
      }
      return null;
    };

    // 1. Primary attempt with user's auth headers (or api-key only)
    const primaryHeaders = cleanAuthorization ? initialHeaders : apiKeyOnlyHeaders;
    const primaryData = await tryDeleteWithHeaders(primaryHeaders);
    if (primaryData !== null) {
      return NextResponse.json(primaryData);
    }

    // 2. Fallback header variants (api-key only, Bearer token, admin auth)
    const retryHeaderVariants: Array<Record<string, string>> = [];
    if (cleanAuthorization) {
      retryHeaderVariants.push(apiKeyOnlyHeaders);
      retryHeaderVariants.push({
        ...initialHeaders,
        authorization: `Bearer ${cleanAuthorization}`,
      });
    }

    const adminAuth = await getUpstreamAdminAuth(sawAuthError || !cleanAuthorization);
    if (adminAuth) {
      const adminHeaders = buildAdminHeaders(apiKey, adminAuth);
      retryHeaderVariants.push(adminHeaders, {
        ...adminHeaders,
        authorization: `Bearer ${adminAuth.accessToken}`,
      });
    }

    for (const headersToTry of retryHeaderVariants) {
      const retryData = await tryDeleteWithHeaders(headersToTry);
      if (retryData !== null) {
        return NextResponse.json(retryData);
      }
    }

    const normalized = handleAxiosError(lastError);
    const detail = extractRawUpstreamDetail(lastError);
    return NextResponse.json(
      {
        message: normalized.message,
        rawMessage: detail.rawMessage,
        upstreamPath,
        upstreamStatus: detail.status,
        errors: normalized.errors ?? {
          upstreamPath,
          upstreamStatus: detail.status,
          rawMessage: detail.rawMessage,
        },
      },
      { status: normalized.status },
    );
  } catch (error: unknown) {
    const normalized = handleAxiosError(error);
    const detail = extractRawUpstreamDetail(error);
    return NextResponse.json(
      {
        message: normalized.message,
        rawMessage: detail.rawMessage,
        upstreamPath,
        upstreamStatus: detail.status,
        errors: normalized.errors ?? {
          upstreamPath,
          upstreamStatus: detail.status,
          rawMessage: detail.rawMessage,
        },
      },
      { status: normalized.status },
    );
  }
}
