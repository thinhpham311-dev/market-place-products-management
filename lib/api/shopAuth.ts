import { NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth/authCookies";
import { isRecord } from "@/lib/utils/extract";

export interface DemoAccount {
  email: string;
  id: string;
  name: string;
  role: string;
  roles: string[];
  passwords: string[];
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: "admin@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d1",
    name: "Admin Shop (Root)",
    role: "SUPER_ADMIN",
    roles: ["SUPER_ADMIN", "admin"],
    passwords: ["novashop", "123456", "admin123"],
  },
  {
    email: "owneradmin@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d8",
    name: "Owner Admin",
    role: "SHOP_OWNER",
    roles: ["SHOP_OWNER"],
    passwords: ["novashop", "123456"],
  },
  {
    email: "owner@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d9",
    name: "Trần Minh (Shop Owner)",
    role: "SHOP_OWNER",
    roles: ["SHOP_OWNER", "owner"],
    passwords: ["novashop", "123456"],
  },
  {
    email: "category@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d4",
    name: "Category Manager",
    role: "CATEGORY_MANAGER",
    roles: ["CATEGORY_MANAGER"],
    passwords: ["123456", "novashop"],
  },
  {
    email: "catalog@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d5",
    name: "Catalog Specialist",
    role: "CATALOG_SPECIALIST",
    roles: ["CATALOG_SPECIALIST"],
    passwords: ["123456", "novashop"],
  },
  {
    email: "warehouse@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d2",
    name: "Trần Minh Kho",
    role: "Kho vận",
    roles: ["warehouse", "inventory"],
    passwords: ["123456", "novashop"],
  },
  {
    email: "sale@novashop.vn",
    id: "66f1a2b3c4d5e6f7a8b9c0d3",
    name: "Nhân viên Bán hàng",
    role: "Sales Staff",
    roles: ["sale", "pos"],
    passwords: ["123456", "novashop"],
  },
];

export const EXISTING_DEMO_EMAILS = new Set(DEMO_ACCOUNTS.map((a) => a.email));

export function createMockJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    }),
  ).toString("base64url");
  const signature = Buffer.from("novashop_mock_signature_2026").toString(
    "base64url",
  );
  return `${header}.${body}.${signature}`;
}

export function extractAuthTokensFromUpstream(
  data: unknown,
  fallbackClientId = "",
): {
  accessToken?: string;
  refreshToken?: string;
  clientId?: string;
  shop?: Record<string, unknown>;
} {
  const root = isRecord(data) ? data : {};
  const metadata =
    (isRecord(root.metadata) && root.metadata) ||
    (isRecord(root.data) && root.data) ||
    root;
  const tokens = isRecord(metadata.tokens) ? metadata.tokens : null;
  const shop =
    (isRecord(metadata.shop) && metadata.shop) ||
    (isRecord(metadata.user) && metadata.user) ||
    undefined;
  const user = isRecord(metadata.user) ? metadata.user : null;

  const accessToken =
    tokens?.accessToken ?? metadata.accessToken ?? metadata.token;
  const refreshToken = tokens?.refreshToken ?? metadata.refreshToken;
  const clientId =
    shop?._id ??
    shop?.id ??
    user?._id ??
    user?.id ??
    metadata.clientId ??
    fallbackClientId;

  return {
    accessToken: accessToken ? String(accessToken) : undefined,
    refreshToken: refreshToken ? String(refreshToken) : undefined,
    clientId: clientId ? String(clientId) : undefined,
    shop,
  };
}

export function attachAuthCookiesIfPresent(
  response: NextResponse,
  tokens: { accessToken?: string; refreshToken?: string; clientId?: string },
): NextResponse {
  if (tokens.accessToken || tokens.refreshToken) {
    setAuthCookies(response, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      clientId: tokens.clientId,
    });
  }
  return response;
}
