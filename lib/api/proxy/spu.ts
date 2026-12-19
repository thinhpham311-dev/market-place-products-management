import axios from "axios";
import { NextResponse } from "next/server";
import { extractArrayByKeys, getHttpErrorStatus, isRecord } from "@/lib/utils/extract";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  didUpstreamMutationSucceed,
  getHttpMethodOrder,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  parseSearchParamsObject,
  safeParseJsonBody,
} from "./core";

const SPU_LIST_KEYS = [
  "spus",
  "products",
  "items",
  "list",
  "results",
  "docs",
  "data",
  "drafts",
  "published",
] as const;

export function extractSpuListFromPayload(
  data: unknown,
): Record<string, unknown>[] | null {
  return extractArrayByKeys(data, SPU_LIST_KEYS);
}

export function buildCandidateIds(
  primaryId: string | undefined,
  body: Record<string, unknown>,
  options: { excludeSpuPrefixInFallback?: boolean } = {},
): string[] {
  const fallbackId =
    typeof body.fallback_id === "string" || typeof body.fallback_id === "number"
      ? String(body.fallback_id)
      : undefined;
  const cleanFallback =
    options.excludeSpuPrefixInFallback && fallbackId?.startsWith("SPU-")
      ? undefined
      : fallbackId;

  const rawCandidates = [
    primaryId,
    typeof body.product_id === "string" || typeof body.product_id === "number"
      ? String(body.product_id)
      : undefined,
    cleanFallback,
    typeof body.spu_id === "string" || typeof body.spu_id === "number"
      ? String(body.spu_id)
      : undefined,
    typeof body._id === "string" ? body._id : undefined,
  ];

  return Array.from(
    new Set(
      rawCandidates
        .filter((val): val is string => Boolean(val && String(val).trim()))
        .map((val) => String(val).trim()),
    ),
  );
}

export async function handleSpuIdMutation(options: {
  req: Request;
  productId: string;
  upstreamPathPrefix: string;
  defaultMethodOrder: readonly ("patch" | "put" | "post")[];
  missingIdMessage?: string;
  sendIdInBody?: boolean;
}): Promise<Response> {
  const {
    req,
    productId,
    upstreamPathPrefix,
    defaultMethodOrder,
    missingIdMessage = "Missing product_id parameter",
    sendIdInBody = false,
  } = options;

  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const body = await safeParseJsonBody(req);
    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, { includeDefaultClientId: false });

    const restBody = { ...body };
    delete restBody.fallback_id;

    const candidateIds = buildCandidateIds(productId, body, {
      excludeSpuPrefixInFallback: true,
    });

    if (candidateIds.length === 0) {
      return NextResponse.json({ message: missingIdMessage }, { status: 400 });
    }

    const methodOrder = getHttpMethodOrder(req.method, defaultMethodOrder);
    let firstStructuredError: unknown = null;
    let lastError: unknown = null;
    let lastFallbackSuccessResponse: unknown = null;

    const runMutationAttempt = async (
      headersToUse: Record<string, string>,
    ): Promise<{ succeeded: boolean; data?: unknown; sawAuthError: boolean }> => {
      let sawAuthError = false;

      for (const targetId of candidateIds) {
        const upstreamUrl = `${upstreamBase}${upstreamPathPrefix}/${encodeURIComponent(targetId)}`;
        const primaryPayload = sendIdInBody
          ? { ...restBody, product_id: targetId, _id: targetId }
          : restBody;

        for (const method of methodOrder) {
          try {
            const { data: dataResponse } = await axios({
              url: upstreamUrl,
              method,
              params: { product_id: targetId },
              data: primaryPayload,
              headers: headersToUse,
              timeout: 12000,
            });

            if (didUpstreamMutationSucceed(dataResponse)) {
              return { succeeded: true, data: dataResponse, sawAuthError };
            }

            lastFallbackSuccessResponse = dataResponse;
            break;
          } catch (err: unknown) {
            lastError = err;
            const resp =
              isRecord(err) && isRecord(err.response) ? err.response : null;
            const status =
              typeof resp?.status === "number" ? resp.status : undefined;

            if (resp?.data && isRecord(resp.data) && !firstStructuredError) {
              firstStructuredError = err;
            }

            if (status === 401 || status === 403) {
              sawAuthError = true;
              return { succeeded: false, sawAuthError: true };
            }

            if (
              status === 400 &&
              !sendIdInBody &&
              Object.keys(primaryPayload).length > 0
            ) {
              try {
                const { data: cleanBodyData } = await axios({
                  url: upstreamUrl,
                  method,
                  params: { product_id: targetId },
                  data: {},
                  headers: headersToUse,
                  timeout: 12000,
                });
                if (didUpstreamMutationSucceed(cleanBodyData)) {
                  return { succeeded: true, data: cleanBodyData, sawAuthError };
                }
                lastFallbackSuccessResponse = cleanBodyData;
                break;
              } catch (cleanErr: unknown) {
                lastError = cleanErr;
              }
            }

            if (status === 404 || status === 405) {
              continue;
            }

            break;
          }
        }
      }

      return { succeeded: false, sawAuthError };
    };

    const primaryResult = await runMutationAttempt(initialHeaders);
    if (primaryResult.succeeded) {
      return NextResponse.json(primaryResult.data);
    }

    const retryHeaderVariants: Array<Record<string, string>> = [];
    if (cleanAuthorization) {
      retryHeaderVariants.push({
        ...initialHeaders,
        authorization: `Bearer ${cleanAuthorization}`,
      });
    }

    const adminAuth = await getUpstreamAdminAuth(
      primaryResult.sawAuthError || !cleanAuthorization,
    );
    if (adminAuth) {
      const adminHeaders = buildAdminHeaders(apiKey, adminAuth);
      retryHeaderVariants.push(adminHeaders, {
        ...adminHeaders,
        authorization: `Bearer ${adminAuth.accessToken}`,
      });
    }

    for (const headersToTry of retryHeaderVariants) {
      const retryResult = await runMutationAttempt(headersToTry);
      if (retryResult.succeeded) {
        return NextResponse.json(retryResult.data);
      }
    }

    if (lastFallbackSuccessResponse) {
      return NextResponse.json(lastFallbackSuccessResponse);
    }

    throw firstStructuredError || lastError;
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

function isErrorPayload(data: unknown): boolean {
  if (!isRecord(data)) return false;
  if (data.status === "error" || data.status === "fail") return true;
  const code = Number(
    data.code ??
      data.statusCode ??
      (typeof data.status === "number" ? data.status : 0),
  );
  return code >= 400;
}

function isUsableSpuListPayload(
  data: unknown,
  requireNonEmpty: boolean,
): boolean {
  if (!data || isErrorPayload(data)) return false;
  const list = extractSpuListFromPayload(data);
  if (requireNonEmpty) {
    return Boolean(list && list.length > 0);
  }
  return list !== null || isRecord(data);
}

export async function handleSpuListRequest(options: {
  req: Request;
  method: "GET" | "POST";
  upstreamPath: string;
  includePublicAllFallback?: boolean;
  requireNonEmptyInitialOnPost?: boolean;
  emptyMessage: string;
}): Promise<Response> {
  const {
    req,
    method,
    upstreamPath,
    includePublicAllFallback = false,
    requireNonEmptyInitialOnPost = false,
    emptyMessage,
  } = options;

  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req);

    const { queryString, queryObj } = parseSearchParamsObject(req.url);
    const body = method === "POST" ? await safeParseJsonBody(req) : undefined;
    const effectiveParams =
      body && Object.keys(body).length > 0 ? body : queryObj;
    const requireNonEmpty = method === "POST" && requireNonEmptyInitialOnPost;

    const buildUrl = (path: string, qs?: string) =>
      `${upstreamBase}${path}${qs ? `?${qs}` : ""}`;

    const attemptWithHeaders = async (
      headersToUse: Record<string, string>,
    ): Promise<{ data: unknown | null; lastStatus?: number }> => {
      let lastStatus: number | undefined;
      const primaryQs = method === "GET" ? queryString : "";
      const primaryUrl = buildUrl(upstreamPath, primaryQs);

      try {
        const { data } = await axios.get(primaryUrl, {
          headers: headersToUse,
          ...(body ? { params: body } : {}),
          timeout: 12000,
        });
        if (isUsableSpuListPayload(data, requireNonEmpty)) {
          return { data };
        }
        if (isErrorPayload(data)) {
          const code = Number(
            (isRecord(data) && (data.code ?? data.statusCode ?? data.status)) ||
              500,
          );
          lastStatus = Number.isFinite(code) && code >= 400 ? code : 500;
        } else if (data) {
          return { data };
        }
      } catch (getErr: unknown) {
        lastStatus = getHttpErrorStatus(getErr);
      }

      if (method === "GET" && (lastStatus === 404 || lastStatus === 405)) {
        try {
          const { data } = await axios.post(
            buildUrl(upstreamPath),
            effectiveParams,
            { headers: headersToUse, timeout: 12000 },
          );
          if (isUsableSpuListPayload(data, requireNonEmpty)) {
            return { data };
          }
        } catch {
          // ignore
        }
      }

      if (queryString && (lastStatus === 400 || lastStatus === 500)) {
        const limitNum = Number(queryObj.limit);
        const pageNum = Number(queryObj.page);
        if (
          Number.isFinite(limitNum) &&
          limitNum > 0 &&
          Number.isFinite(pageNum) &&
          pageNum > 0
        ) {
          const skipVal = Math.max(0, (pageNum - 1) * limitNum);
          try {
            const { data } = await axios.get(
              buildUrl(upstreamPath, `limit=${limitNum}&skip=${skipVal}`),
              { headers: headersToUse, timeout: 12000 },
            );
            if (isUsableSpuListPayload(data, requireNonEmpty)) {
              return { data };
            }
          } catch {
            // ignore
          }
        }

        try {
          const { data } = await axios.get(buildUrl(upstreamPath), {
            headers: headersToUse,
            timeout: 12000,
          });
          if (isUsableSpuListPayload(data, requireNonEmpty)) {
            return { data };
          }
        } catch {
          // ignore
        }
      }

      if (lastStatus === 404 && upstreamPath.endsWith("/list")) {
        const altPath = upstreamPath.slice(0, -"/list".length);
        try {
          const { data } = await axios.get(buildUrl(altPath, primaryQs), {
            headers: headersToUse,
            ...(body ? { params: body } : {}),
            timeout: 12000,
          });
          if (isUsableSpuListPayload(data, requireNonEmpty)) {
            return { data };
          }
        } catch {
          // ignore
        }
      }

      return { data: null, lastStatus };
    };

    const primaryAttempt = await attemptWithHeaders(initialHeaders);
    if (primaryAttempt.data) {
      return NextResponse.json(primaryAttempt.data);
    }

    const fallbackHeaderVariants: Array<Record<string, string>> = [];
    if (cleanAuthorization) {
      fallbackHeaderVariants.push({
        ...initialHeaders,
        authorization: `Bearer ${cleanAuthorization}`,
      });
    }

    const shouldTryAdmin =
      !initialHeaders["authorization"] ||
      primaryAttempt.lastStatus === 401 ||
      primaryAttempt.lastStatus === 403 ||
      primaryAttempt.lastStatus === 500 ||
      requireNonEmpty;

    if (shouldTryAdmin) {
      const auth = await getUpstreamAdminAuth(
        primaryAttempt.lastStatus === 401 || primaryAttempt.lastStatus === 403,
      );
      if (auth) {
        const adminHeaders = buildAdminHeaders(apiKey, auth);
        fallbackHeaderVariants.push(adminHeaders, {
          ...adminHeaders,
          authorization: `Bearer ${auth.accessToken}`,
        });
      }
    }

    for (const headersToTry of fallbackHeaderVariants) {
      const retryAttempt = await attemptWithHeaders(headersToTry);
      if (retryAttempt.data) {
        return NextResponse.json(retryAttempt.data);
      }
    }

    if (includePublicAllFallback) {
      try {
        const allUrl = buildUrl(
          "/v1/api/product/spu/all/list",
          method === "GET" ? queryString : "",
        );
        const { data: allData } = await axios.get(allUrl, {
          headers: {
            "Content-Type": "application/json",
            [REQUEST_HEADER_API_KEY]: apiKey,
          },
          ...(body ? { params: body } : {}),
          timeout: 12000,
        });
        const allSpus = extractSpuListFromPayload(allData);
        if (allSpus && allSpus.length > 0) {
          return NextResponse.json(allData);
        }
      } catch {
        // ignore
      }
    }

    return NextResponse.json({
      message: emptyMessage,
      status: 200,
      metadata: [],
    });
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
