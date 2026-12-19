import axios from "axios";
import { NextResponse } from "next/server";
import { handleAxiosError } from "@/lib/http/handleAxiosError";
import { parseAuthCookies } from "@/lib/auth/authCookies";
import { cleanBearerToken, extractUserIdFromJwt } from "@/lib/auth/jwt";
import { isRecord } from "@/lib/utils/extract";
import {
  NEXT_PUBLIC_API_KEY,
  REQUEST_HEADER_API_KEY,
  REQUEST_HEADER_AUTH_KEY,
  REQUEST_HEADER_CLIENT_ID,
} from "@/constants/api/api.constant";

const DEFAULT_FALLBACK_CLIENT_ID = "66f1a2b3c4d5e6f7a8b9c0d1";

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
    jwtClientId ||
    headerClientId ||
    (includeDefaultClientId ? DEFAULT_FALLBACK_CLIENT_ID : "");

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
