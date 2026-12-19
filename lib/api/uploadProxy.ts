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
