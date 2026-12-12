import axios from "axios";
import { NextResponse } from "next/server";
import { handleAxiosError } from "@/lib/http/handleAxiosError";
import { clearAuthCookies, parseAuthCookies } from "@/lib/auth/authCookies";
import {
  createMisconfiguredResponse,
  getUpstreamApiKey,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import {
  REQUEST_HEADER_API_KEY,
  REQUEST_HEADER_AUTH_KEY,
  REQUEST_HEADER_CLIENT_ID,
} from "@/constants/api/api.constant";

export async function GET(): Promise<Response> {
  return NextResponse.json({
    endpoint: "/api/shop/signout",
    method: "POST",
    upstream: `${getUpstreamBaseUrl()}/v1/api/shop/signout`,
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const body = await safeParseJsonBody(req);
    const apiKey = getUpstreamApiKey(req);
    const cookies = parseAuthCookies(req);

    const authorization =
      req.headers.get("authorization") ||
      req.headers.get(REQUEST_HEADER_AUTH_KEY) ||
      cookies.accessToken ||
      "";
    const clientId =
      req.headers.get(REQUEST_HEADER_CLIENT_ID) ||
      (typeof body.id === "string" ? body.id : "") ||
      cookies.clientId ||
      "";

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      [REQUEST_HEADER_API_KEY]: apiKey,
      ...(authorization ? { authorization } : {}),
      ...(clientId ? { [REQUEST_HEADER_CLIENT_ID]: clientId } : {}),
    };

    let dataResponse: unknown = { message: "Signed out successfully" };
    try {
      const res = await axios.post(`${upstreamBase}/v1/api/shop/signout`, body, {
        headers,
      });
      dataResponse = res.data;
    } catch {
      // Clear local cookies even if upstream fails
    }

    const response = NextResponse.json(dataResponse);
    return clearAuthCookies(response);
  } catch (error: unknown) {
    const normalized = handleAxiosError(error);
    const errorResponse = NextResponse.json(
      {
        message: normalized.message,
        errors: normalized.errors,
      },
      { status: normalized.status },
    );
    return clearAuthCookies(errorResponse);
  }
}
