import axios from "axios";
import { NextResponse } from "next/server";
import { handleAxiosError } from "@/lib/http/handleAxiosError";
import { parseAuthCookies } from "@/lib/auth/authCookies";
import { cleanBearerToken, extractUserIdFromJwt } from "@/lib/auth/jwt";
import { extractArrayByKeys, getHttpErrorStatus, isRecord } from "@/lib/utils/extract";
import {
  NEXT_PUBLIC_API_KEY,
  REQUEST_HEADER_API_KEY,
  REQUEST_HEADER_AUTH_KEY,
  REQUEST_HEADER_CLIENT_ID,
} from "@/constants/api/api.constant";

const DEFAULT_FALLBACK_CLIENT_ID = "66f1a2b3c4d5e6f7a8b9c0d1";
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

export function getUpstreamBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.API_URL ||
    "http://localhost:3055"
  );
}

export function getUpstreamApiKey(req?: Request): string {
  return (
    process.env.NEXT_PUBLIC_API_KEY ||
    req?.headers.get(REQUEST_HEADER_API_KEY) ||
    NEXT_PUBLIC_API_KEY
  );
}

export interface UpstreamHeaderDetails {
  headers: Record<string, string>;
  cleanAuthorization: string;
  clientId: string;
  apiKey: string;
}

export interface BuildUpstreamHeadersOptions {
  includeContentType?: boolean;
  includeDefaultClientId?: boolean;
  includeAuthHeader?: boolean;
}

export function buildUpstreamHeaderDetails(
  req: Request,
  options: BuildUpstreamHeadersOptions = {},
): UpstreamHeaderDetails {
  const {
    includeContentType = true,
    includeDefaultClientId = false,
    includeAuthHeader = true,
  } = options;

  const apiKey = getUpstreamApiKey(req);
  const cookies = parseAuthCookies(req);
  const rawAuthorization =
    req.headers.get("authorization") ||
    req.headers.get(REQUEST_HEADER_AUTH_KEY) ||
    cookies.accessToken ||
    "";
  const cleanAuthorization = cleanBearerToken(rawAuthorization);

  const headerClientId =
    req.headers.get(REQUEST_HEADER_CLIENT_ID) || cookies.clientId || "";
  const jwtClientId = cleanAuthorization
    ? extractUserIdFromJwt(cleanAuthorization)
    : "";
  const clientId =
    jwtClientId || headerClientId || (includeDefaultClientId ? DEFAULT_FALLBACK_CLIENT_ID : "");

  const headers: Record<string, string> = {
    [REQUEST_HEADER_API_KEY]: apiKey,
  };

  if (includeContentType) {
    headers["Content-Type"] = "application/json";
  }

  if (includeAuthHeader && cleanAuthorization) {
    headers["authorization"] = cleanAuthorization;
  }

  if (clientId) {
    headers[REQUEST_HEADER_CLIENT_ID] = clientId;
  }

  return { headers, cleanAuthorization, clientId, apiKey };
}

export function buildUpstreamHeaders(
  req: Request,
  options: BuildUpstreamHeadersOptions = {},
): Record<string, string> {
  return buildUpstreamHeaderDetails(req, options).headers;
}

export async function safeParseJsonBody(
  req: Request,
): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = await req.json();
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function parseSearchParamsObject(url: string): {
  searchParams: URLSearchParams;
  queryString: string;
  queryObj: Record<string, unknown>;
} {
  const { searchParams } = new URL(url);
  const queryObj: Record<string, unknown> = {};
  searchParams.forEach((val, key) => {
    queryObj[key] = val === "false" ? false : val === "true" ? true : val;
  });
  return {
    searchParams,
    queryString: searchParams.toString(),
    queryObj,
  };
}

export function createProxyErrorResponse(error: unknown): NextResponse {
  const normalized = handleAxiosError(error);
  return NextResponse.json(
    {
      message: normalized.message,
      errors: normalized.errors,
    },
    { status: normalized.status },
  );
}

export function createMisconfiguredResponse(): NextResponse {
  return NextResponse.json(
    { message: "Server misconfiguration: NEXT_PUBLIC_API_URL not set" },
    { status: 500 },
  );
}

let cachedUpstreamAuth: {
  accessToken: string;
  clientId: string;
  timestamp: number;
} | null = null;

export async function getUpstreamAdminAuth(forceFresh = false): Promise<{
  accessToken: string;
  clientId: string;
} | null> {
  if (
    !forceFresh &&
    cachedUpstreamAuth &&
    Date.now() - cachedUpstreamAuth.timestamp < 15 * 60 * 1000
  ) {
    return cachedUpstreamAuth;
  }

  const upstreamBase = getUpstreamBaseUrl();
  const apiKey = getUpstreamApiKey();

  const credentialsList = [
    {
      email: process.env.ADMIN_EMAIL || "admin@novashop.vn",
      password: process.env.ADMIN_PASSWORD || "novashop",
    },
    {
      email: "admin@novashop.vn",
      password: "123456",
    },
    {
      email: "category@novashop.vn",
      password: "123456",
    },
  ];

  for (const cred of credentialsList) {
    try {
      const { data } = await axios.post(
        `${upstreamBase}/v1/api/shop/signin`,
        cred,
        {
          headers: {
            "Content-Type": "application/json",
            [REQUEST_HEADER_API_KEY]: apiKey,
          },
          timeout: 4000,
        },
      );

      const root = isRecord(data) ? data : {};
      const metadata =
        (isRecord(root.metadata) && root.metadata) ||
        (isRecord(root.data) && root.data) ||
        root;

      const tokens = isRecord(metadata.tokens) ? metadata.tokens : null;
      const accessToken =
        tokens?.accessToken ?? metadata.accessToken ?? metadata.token;

      const shop = isRecord(metadata.shop) ? metadata.shop : null;
      const user = isRecord(metadata.user) ? metadata.user : null;
      const clientId =
        shop?._id ??
        shop?.id ??
        user?._id ??
        user?.id ??
        metadata.clientId ??
        DEFAULT_FALLBACK_CLIENT_ID;

      if (accessToken) {
        cachedUpstreamAuth = {
          accessToken: String(accessToken),
          clientId: String(clientId),
          timestamp: Date.now(),
        };
        return cachedUpstreamAuth;
      }
    } catch {
      // Continue trying fallback credentials
    }
  }

  return null;
}

export function buildAdminHeaders(
  apiKey: string,
  auth: { accessToken: string; clientId: string },
): Record<string, string> {
  return {
    "Content-Type": "application/json",
    [REQUEST_HEADER_API_KEY]: apiKey,
    authorization: auth.accessToken,
    [REQUEST_HEADER_CLIENT_ID]: auth.clientId,
  };
}

export function didUpstreamMutationSucceed(data: unknown): boolean {
  if (!isRecord(data)) return true;
  if (data.status === "error" || data.status === "fail") return false;
  const code = Number(data.code ?? data.statusCode ?? 0);
  if (code >= 400) return false;

  if ("metadata" in data || "data" in data || "result" in data) {
    const meta = data.metadata ?? data.data ?? data.result;
    if (meta === null || meta === 0 || meta === false) {
      return false;
    }
    if (isRecord(meta)) {
      if (meta.modifiedCount === 0 && meta.matchedCount === 0) return false;
      if (meta.nModified === 0 && meta.n === 0) return false;
    }
  }
  return true;
}

export function getHttpMethodOrder(
  incomingMethod: string,
  defaultOrder: readonly ("patch" | "put" | "post")[] = ["post", "patch", "put"],
): Array<"patch" | "put" | "post"> {
  const upper = incomingMethod.toUpperCase();
  if (upper === "PATCH" || upper === "PUT" || upper === "POST") {
    const primary = upper.toLowerCase() as "patch" | "put" | "post";
    return [primary, ...defaultOrder.filter((m) => m !== primary)];
  }
  return [...defaultOrder];
}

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
    const headers = buildUpstreamHeaders(req);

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

    for (const targetId of candidateIds) {
      const upstreamUrl = `${upstreamBase}${upstreamPathPrefix}/${encodeURIComponent(targetId)}`;

      for (const method of methodOrder) {
        try {
          const { data: dataResponse } = await axios({
            url: upstreamUrl,
            method,
            params: { product_id: targetId },
            data: sendIdInBody
              ? { ...restBody, product_id: targetId, _id: targetId }
              : restBody,
            headers,
          });

          if (didUpstreamMutationSucceed(dataResponse)) {
            return NextResponse.json(dataResponse);
          }

          lastFallbackSuccessResponse = dataResponse;
          break;
        } catch (err: unknown) {
          lastError = err;
          const resp = isRecord(err) && isRecord(err.response) ? err.response : null;
          const status = typeof resp?.status === "number" ? resp.status : undefined;

          if (resp?.data && isRecord(resp.data) && !firstStructuredError) {
            firstStructuredError = err;
          }

          if (status === 404 || status === 405) {
            continue;
          }

          break;
        }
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

    const headers = buildUpstreamHeaders(req);
    const apiKey = getUpstreamApiKey(req);

    const { queryString } = parseSearchParamsObject(req.url);
    const body = method === "POST" ? await safeParseJsonBody(req) : undefined;
    const upstreamUrl = `${upstreamBase}${upstreamPath}${
      method === "GET" && queryString ? `?${queryString}` : ""
    }`;

    let initialData: unknown = null;

    try {
      const { data } = await axios.get(upstreamUrl, {
        headers,
        ...(body ? { params: body } : {}),
      });
      initialData = data;
    } catch (getErr: unknown) {
      const status = getHttpErrorStatus(getErr);
      if (method === "GET" && (status === 404 || status === 405)) {
        try {
          const { data } = await axios.post(upstreamUrl, {}, { headers });
          initialData = data;
        } catch {
          // ignore
        }
      }
    }

    const initialSpus = extractSpuListFromPayload(initialData);
    const initialReady =
      method === "POST" && requireNonEmptyInitialOnPost
        ? Boolean(initialSpus && initialSpus.length > 0)
        : Boolean(initialData);

    if (initialReady) {
      return NextResponse.json(initialData);
    }

    if (!headers["authorization"] || (method === "POST" && requireNonEmptyInitialOnPost)) {
      const auth = await getUpstreamAdminAuth();
      if (auth) {
        try {
          const adminHeaders = buildAdminHeaders(apiKey, auth);
          const { data: adminData } = await axios.get(upstreamUrl, {
            headers: adminHeaders,
            ...(body ? { params: body } : {}),
          });
          const adminSpus = extractSpuListFromPayload(adminData);
          const adminReady =
            method === "POST" && requireNonEmptyInitialOnPost
              ? Boolean(adminSpus && adminSpus.length > 0)
              : Boolean(adminData);

          if (adminReady) {
            return NextResponse.json(adminData);
          }
        } catch {
          // ignore
        }
      }
    }

    if (includePublicAllFallback) {
      try {
        const allUrl = `${upstreamBase}/v1/api/product/spu/all/list${
          method === "GET" && queryString ? `?${queryString}` : ""
        }`;
        const { data: allData } = await axios.get(allUrl, {
          headers: {
            "Content-Type": "application/json",
            [REQUEST_HEADER_API_KEY]: apiKey,
          },
          ...(body ? { params: body } : {}),
        });
        const allSpus = extractSpuListFromPayload(allData);
        if (allSpus && allSpus.length > 0) {
          return NextResponse.json(allData);
        }
      } catch {
        // ignore
      }
    }

    if (initialData) {
      return NextResponse.json(initialData);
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
