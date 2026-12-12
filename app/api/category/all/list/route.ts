import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaders,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamBaseUrl,
  parseSearchParamsObject,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import {
  extractArrayByKeys,
  getHttpErrorStatus,
  isRecord,
} from "@/lib/utils/extract";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";

const CATEGORY_LIST_KEYS = [
  "categories",
  "category",
  "list",
  "items",
  "docs",
  "results",
  "data",
] as const;

function getCategoryItemKey(item: Record<string, unknown>): string {
  return String(
    item._id ??
      item.category_id ??
      item.id ??
      item.category_slug ??
      item.category_name ??
      JSON.stringify(item),
  );
}

function mergeCategoryChildren(
  children1?: unknown[],
  children2?: unknown[],
): Record<string, unknown>[] | undefined {
  const list1 = Array.isArray(children1) ? children1.filter(isRecord) : null;
  const list2 = Array.isArray(children2) ? children2.filter(isRecord) : null;
  if (!list1 && !list2) return undefined;
  if (!list2 || list2.length === 0) return list1 ?? undefined;
  if (!list1 || list1.length === 0) return list2;

  const childMap = new Map<string, Record<string, unknown>>();
  for (const c of list1) {
    childMap.set(getCategoryItemKey(c), c);
  }
  for (const c of list2) {
    const k = getCategoryItemKey(c);
    const existing = childMap.get(k);
    if (existing) {
      childMap.set(k, {
        ...existing,
        ...c,
        category_active:
          c.category_active !== undefined
            ? c.category_active
            : existing.category_active,
        children: mergeCategoryChildren(
          existing.children as unknown[] | undefined,
          c.children as unknown[] | undefined,
        ),
      });
    } else {
      childMap.set(k, c);
    }
  }
  return Array.from(childMap.values());
}

function mergeCategoryPayloads(primary: unknown, secondary: unknown): unknown {
  const arr1 = extractArrayByKeys(primary, CATEGORY_LIST_KEYS);
  const arr2 = extractArrayByKeys(secondary, CATEGORY_LIST_KEYS);
  if (!arr1 && !arr2) return primary ?? secondary;
  if (!arr2 || arr2.length === 0) return primary;
  if (!arr1 || arr1.length === 0) return secondary;

  const keys1 = new Set(arr1.map(getCategoryItemKey));
  const keys2 = new Set(arr2.map(getCategoryItemKey));

  const byKey2 = new Map<string, Record<string, unknown>>();
  for (const item of arr2) {
    byKey2.set(getCategoryItemKey(item), item);
  }

  const seen = new Set<string>();
  const merged: Record<string, unknown>[] = [];

  for (const item of arr1) {
    const key = getCategoryItemKey(item);
    if (seen.has(key)) continue;
    seen.add(key);

    const matchedInSecondary = byKey2.get(key);
    const explicitActive =
      item.category_active !== undefined
        ? item.category_active
        : matchedInSecondary?.category_active;
    const inferredActive =
      explicitActive !== undefined
        ? explicitActive
        : keys2.has(key) && keys1.size > keys2.size
          ? false
          : undefined;

    const mergedChildren = mergeCategoryChildren(
      item.children as unknown[] | undefined,
      matchedInSecondary?.children as unknown[] | undefined,
    );

    merged.push({
      ...item,
      ...(inferredActive !== undefined
        ? { category_active: inferredActive }
        : {}),
      ...(mergedChildren ? { children: mergedChildren } : {}),
    });
  }

  for (const item of arr2) {
    const key = getCategoryItemKey(item);
    if (seen.has(key)) continue;
    seen.add(key);

    const inferredActive =
      item.category_active !== undefined
        ? item.category_active
        : !keys1.has(key)
          ? false
          : undefined;
    merged.push({
      ...item,
      ...(inferredActive !== undefined
        ? { category_active: inferredActive }
        : {}),
    });
  }

  if (Array.isArray(primary)) return merged;
  if (isRecord(primary)) {
    if (Array.isArray(primary.metadata)) {
      return { ...primary, metadata: merged };
    }
    if (Array.isArray(primary.data)) {
      return { ...primary, data: merged };
    }
    if (isRecord(primary.metadata)) {
      for (const key of CATEGORY_LIST_KEYS) {
        if (Array.isArray(primary.metadata[key])) {
          return {
            ...primary,
            metadata: {
              ...primary.metadata,
              [key]: merged,
            },
          };
        }
      }
    }
  }
  return {
    ...(isRecord(primary) ? primary : {}),
    metadata: merged,
  };
}

async function fetchUpstreamCategoryList(
  upstreamUrl: string,
  headers: Record<string, string>,
  params?: Record<string, unknown>,
): Promise<unknown> {
  const apiKeyOnlyHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    [REQUEST_HEADER_API_KEY]: headers[REQUEST_HEADER_API_KEY],
  };

  try {
    const { data } = await axios.get(upstreamUrl, {
      headers,
      params,
      data: params,
    });
    return data;
  } catch (getErr: unknown) {
    const status = getHttpErrorStatus(getErr);

    if (
      headers.authorization &&
      (status === 401 || status === 403 || status === 500)
    ) {
      try {
        const { data: publicGetResponse } = await axios.get(upstreamUrl, {
          headers: apiKeyOnlyHeaders,
          params,
          data: params,
        });
        return publicGetResponse;
      } catch {
        // Fall through to POST fallback
      }
    }

    if (status === 400 || status === 404 || status === 405) {
      const { data: postDataResponse } = await axios.post(
        upstreamUrl,
        params || {},
        { headers, params },
      );
      return postDataResponse;
    }
    throw getErr;
  }
}

export async function GET(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { searchParams, queryObj } = parseSearchParamsObject(req.url);
    const hasExplicitActiveParam = searchParams.has("category_active");
    const upstreamBaseUrl = `${upstreamBase}/v1/api/category/all/list`;
    const headers = buildUpstreamHeaders(req);

    if (hasExplicitActiveParam) {
      const dataResponse = await fetchUpstreamCategoryList(
        upstreamBaseUrl,
        headers,
        queryObj,
      );
      return NextResponse.json(dataResponse);
    }

    const [defaultRes, inactiveRes] = await Promise.allSettled([
      fetchUpstreamCategoryList(upstreamBaseUrl, headers, queryObj),
      fetchUpstreamCategoryList(upstreamBaseUrl, headers, {
        ...queryObj,
        category_active: false,
      }),
    ]);

    if (
      defaultRes.status === "fulfilled" &&
      inactiveRes.status === "fulfilled"
    ) {
      return NextResponse.json(
        mergeCategoryPayloads(defaultRes.value, inactiveRes.value),
      );
    }
    if (defaultRes.status === "fulfilled") {
      return NextResponse.json(defaultRes.value);
    }
    if (inactiveRes.status === "fulfilled") {
      return NextResponse.json(inactiveRes.value);
    }

    throw defaultRes.reason;
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const body = await safeParseJsonBody(req);
    const headers = buildUpstreamHeaders(req);

    const { data } = await axios.get(`${upstreamBase}/v1/api/category/all/list`, {
      headers,
      params: body,
    });

    return NextResponse.json(data);
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
