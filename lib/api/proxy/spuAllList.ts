import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  parseSearchParamsObject,
  safeParseJsonBody,
} from "./core";
import { extractSpuListFromPayload } from "./spu";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";
import { getHttpErrorStatus, isRecord } from "@/lib/utils/extract";

const TIMEOUT_MS = 15000;
const MIN_UPSTREAM_POOL_LIMIT = 200;

interface UpstreamFetchResult {
  items: Record<string, unknown>[];
  total: number | null;
  ok: boolean;
  error?: unknown;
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

function extractTotalFromPayload(data: unknown): number | null {
  let found: number | null = null;
  const inspect = (obj: unknown, depth = 0) => {
    if (depth > 3 || !isRecord(obj) || found !== null) return;
    const candidate =
      obj.total ??
      obj.totalCount ??
      obj.total_count ??
      obj.totalItems ??
      obj.total_items ??
      obj.totalDocs ??
      obj.count;
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      found = candidate;
      return;
    }
    for (const key of ["metadata", "data", "result", "pagination", "meta"] as const) {
      if (isRecord(obj[key])) {
        inspect(obj[key], depth + 1);
      }
    }
  };
  inspect(data);
  return found;
}

function getSpuDedupKey(item: Record<string, unknown>, fallbackIdx: number): string {
  const candidates = [item._id, item.spu_id, item.product_id, item.id];
  for (const val of candidates) {
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str && str !== "undefined" && str !== "null") {
        return str;
      }
    }
  }
  return `spu-idx-${fallbackIdx}`;
}

function resolveItemStatus(item: Record<string, unknown>): "active" | "draft" | "archived" {
  if (item.isDeleted === true) return "archived";
  if (item.isPublished === true) return "active";
  if (item.isDraft === true || item.isPublished === false) return "draft";
  return "active";
}

function resolveItemStock(item: Record<string, unknown>): number {
  return Number(
    item.product_quantity ?? item.spu_quantity ?? item.quantity ?? item.stock ?? 0,
  );
}

async function fetchSpuEndpoint(options: {
  upstreamBase: string;
  upstreamPath: string;
  queryString: string;
  params: Record<string, unknown>;
  headerVariants: Array<Record<string, string>>;
}): Promise<UpstreamFetchResult> {
  const { upstreamBase, upstreamPath, queryString, params, headerVariants } = options;

  const fullUrl = `${upstreamBase}${upstreamPath}${queryString ? `?${queryString}` : ""}`;
  const cleanUrl = `${upstreamBase}${upstreamPath}`;

  let lastError: unknown = null;

  for (const headersToUse of headerVariants) {
    try {
      const { data } = await axios.get(fullUrl, {
        headers: headersToUse,
        timeout: TIMEOUT_MS,
      });

      if (data && !isErrorPayload(data)) {
        return {
          items: extractSpuListFromPayload(data) ?? [],
          total: extractTotalFromPayload(data),
          ok: true,
        };
      }
    } catch (getErr: unknown) {
      lastError = getErr;
      const status = getHttpErrorStatus(getErr);

      if (status === 404 || status === 405) {
        try {
          const { data } = await axios.post(cleanUrl, params, {
            headers: headersToUse,
            timeout: TIMEOUT_MS,
          });
          if (data && !isErrorPayload(data)) {
            return {
              items: extractSpuListFromPayload(data) ?? [],
              total: extractTotalFromPayload(data),
              ok: true,
            };
          }
        } catch (postErr: unknown) {
          lastError = postErr;
        }

        if (status === 404 && upstreamPath.endsWith("/list")) {
          const altPath = upstreamPath.slice(0, -"/list".length);
          const altUrl = `${upstreamBase}${altPath}${queryString ? `?${queryString}` : ""}`;
          try {
            const { data } = await axios.get(altUrl, {
              headers: headersToUse,
              timeout: TIMEOUT_MS,
            });
            if (data && !isErrorPayload(data)) {
              return {
                items: extractSpuListFromPayload(data) ?? [],
                total: extractTotalFromPayload(data),
                ok: true,
              };
            }
          } catch {
            // ignore
          }
        }
      }

      if (queryString && (status === 400 || status === 500)) {
        try {
          const { data } = await axios.get(cleanUrl, {
            headers: headersToUse,
            timeout: TIMEOUT_MS,
          });
          if (data && !isErrorPayload(data)) {
            return {
              items: extractSpuListFromPayload(data) ?? [],
              total: extractTotalFromPayload(data),
              ok: true,
            };
          }
        } catch {
          // Continue to next header variant
        }
      }
    }
  }

  return { items: [], total: null, ok: false, error: lastError };
}

function normalizeSpuStatusFlags(
  item: Record<string, unknown>,
  source: "all" | "published" | "drafted",
): Record<string, unknown> {
  if (source === "published") {
    return {
      ...item,
      isPublished: item.isPublished !== undefined ? item.isPublished : true,
      isDraft: item.isDraft !== undefined ? item.isDraft : false,
    };
  }
  if (source === "drafted") {
    return {
      ...item,
      isDraft: item.isDraft !== undefined ? item.isDraft : true,
      isPublished: item.isPublished !== undefined ? item.isPublished : false,
    };
  }
  return item;
}

export async function handleAllSpuListRequest(
  req: Request,
  method: "GET" | "POST",
): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, { includeDefaultClientId: false });

    const { queryObj } = parseSearchParamsObject(req.url);
    const body = method === "POST" ? await safeParseJsonBody(req) : undefined;
    const effectiveParams =
      body && Object.keys(body).length > 0 ? body : queryObj;

    const requestedPage = Math.max(1, Number(effectiveParams.page) || 1);
    const hasExplicitLimit =
      effectiveParams.limit !== undefined &&
      effectiveParams.limit !== null &&
      Number(effectiveParams.limit) > 0;
    const requestedLimit = hasExplicitLimit
      ? Math.min(Math.max(1, Number(effectiveParams.limit)), 200)
      : 50;
    const requestedStatus =
      typeof effectiveParams.status === "string"
        ? effectiveParams.status.trim().toLowerCase()
        : "";

    const upstreamPoolLimit = Math.max(
      requestedPage * requestedLimit,
      MIN_UPSTREAM_POOL_LIMIT,
    );
    const upstreamParams: Record<string, unknown> = {
      limit: upstreamPoolLimit,
      page: 1,
    };
    const upstreamQs = `limit=${upstreamPoolLimit}&page=1`;

    const apiKeyOnlyHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      [REQUEST_HEADER_API_KEY]: apiKey,
    };

    const authHeaderVariants: Array<Record<string, string>> = [];
    if (cleanAuthorization) {
      authHeaderVariants.push(initialHeaders, {
        ...initialHeaders,
        authorization: `Bearer ${cleanAuthorization}`,
      });
    }

    const adminAuth = !cleanAuthorization ? await getUpstreamAdminAuth() : null;
    if (adminAuth) {
      const adminHeaders = buildAdminHeaders(apiKey, adminAuth);
      authHeaderVariants.push(adminHeaders, {
        ...adminHeaders,
        authorization: `Bearer ${adminAuth.accessToken}`,
      });
    }

    const publicFirstVariants: Array<Record<string, string>> = [
      ...authHeaderVariants,
      apiKeyOnlyHeaders,
    ];

    const [allRes, publishedRes, draftedRes] = await Promise.all([
      fetchSpuEndpoint({
        upstreamBase,
        upstreamPath: "/v1/api/product/spu/all/list",
        queryString: upstreamQs,
        params: upstreamParams,
        headerVariants: publicFirstVariants,
      }),
      fetchSpuEndpoint({
        upstreamBase,
        upstreamPath: "/v1/api/product/spu/published/list",
        queryString: upstreamQs,
        params: upstreamParams,
        headerVariants:
          authHeaderVariants.length > 0 ? authHeaderVariants : [apiKeyOnlyHeaders],
      }),
      fetchSpuEndpoint({
        upstreamBase,
        upstreamPath: "/v1/api/product/spu/drafted/list",
        queryString: upstreamQs,
        params: upstreamParams,
        headerVariants:
          authHeaderVariants.length > 0 ? authHeaderVariants : [apiKeyOnlyHeaders],
      }),
    ]);

    let finalPublished = publishedRes;
    let finalDrafted = draftedRes;

    if (cleanAuthorization && (!publishedRes.ok || !draftedRes.ok)) {
      const freshAdmin = await getUpstreamAdminAuth(true);
      if (freshAdmin) {
        const adminHeaders = buildAdminHeaders(apiKey, freshAdmin);
        const adminVariants = [
          adminHeaders,
          { ...adminHeaders, authorization: `Bearer ${freshAdmin.accessToken}` },
        ];

        const [retryPub, retryDraft] = await Promise.all([
          !publishedRes.ok
            ? fetchSpuEndpoint({
                upstreamBase,
                upstreamPath: "/v1/api/product/spu/published/list",
                queryString: upstreamQs,
                params: upstreamParams,
                headerVariants: adminVariants,
              })
            : Promise.resolve(publishedRes),
          !draftedRes.ok
            ? fetchSpuEndpoint({
                upstreamBase,
                upstreamPath: "/v1/api/product/spu/drafted/list",
                queryString: upstreamQs,
                params: upstreamParams,
                headerVariants: adminVariants,
              })
            : Promise.resolve(draftedRes),
        ]);

        finalPublished = retryPub;
        finalDrafted = retryDraft;
      }
    }

    if (!allRes.ok && !finalPublished.ok && !finalDrafted.ok) {
      const firstErr = allRes.error || finalPublished.error || finalDrafted.error;
      if (firstErr) {
        return createProxyErrorResponse(firstErr);
      }
    }

    const mergedMap = new Map<string, Record<string, unknown>>();
    const upsertItems = (
      items: Record<string, unknown>[],
      source: "all" | "published" | "drafted",
    ) => {
      items.forEach((rawItem, idx) => {
        const normalized = normalizeSpuStatusFlags(rawItem, source);
        const key = getSpuDedupKey(normalized, idx);
        const existing = mergedMap.get(key);
        if (!existing) {
          mergedMap.set(key, normalized);
        } else {
          mergedMap.set(key, {
            ...existing,
            ...normalized,
            ...(source === "published"
              ? { isPublished: true, isDraft: false }
              : source === "drafted"
                ? { isDraft: true, isPublished: false }
                : {}),
          });
        }
      });
    };

    upsertItems(allRes.items, "all");
    upsertItems(finalPublished.items, "published");
    upsertItems(finalDrafted.items, "drafted");

    const allMergedItems = Array.from(mergedMap.values()).sort((a, b) => {
      const timeA = a.createdAt ? new Date(String(a.createdAt)).getTime() : 0;
      const timeB = b.createdAt ? new Date(String(b.createdAt)).getTime() : 0;
      return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
    });

    let publishedCount = 0;
    let draftedCount = 0;
    let outOfStockCount = 0;
    let archivedCount = 0;

    for (const item of allMergedItems) {
      const st = resolveItemStatus(item);
      if (st === "active") publishedCount += 1;
      else if (st === "draft") draftedCount += 1;
      else if (st === "archived") archivedCount += 1;

      if (resolveItemStock(item) === 0) outOfStockCount += 1;
    }

    const filteredItems =
      requestedStatus && requestedStatus !== "all"
        ? allMergedItems.filter((item) => {
            if (requestedStatus === "out_of_stock") {
              return resolveItemStock(item) === 0;
            }
            return resolveItemStatus(item) === requestedStatus;
          })
        : allMergedItems;

    const total = filteredItems.length;
    const totalPages = Math.max(1, Math.ceil(total / requestedLimit));
    const safePage = Math.min(requestedPage, totalPages);
    const startIndex = (safePage - 1) * requestedLimit;
    const paginatedItems = hasExplicitLimit
      ? filteredItems.slice(startIndex, startIndex + requestedLimit)
      : filteredItems;

    return NextResponse.json({
      message: "Get list all SPU (published & draft) successfully",
      status: 200,
      metadata: paginatedItems,
      pagination: {
        page: safePage,
        limit: requestedLimit,
        total,
        totalPages,
        hasNextPage: safePage < totalPages,
        hasPrevPage: safePage > 1,
        allCount: allMergedItems.length,
        publishedCount,
        draftedCount,
        outOfStockCount,
        archivedCount,
      },
    });
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
