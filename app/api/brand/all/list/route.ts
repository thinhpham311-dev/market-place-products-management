import axios from "axios";
import { NextResponse } from "next/server";
import { handleAxiosError } from "@/lib/http/handleAxiosError";
import { parseAuthCookies } from "@/lib/auth/authCookies";
import {
  NEXT_PUBLIC_API_KEY,
  REQUEST_HEADER_API_KEY,
  REQUEST_HEADER_AUTH_KEY,
  REQUEST_HEADER_CLIENT_ID,
} from "@/constants/api/api.constant";

const API_NEXT =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  process.env.API_URL ||
  "http://localhost:3055";

function extractUserIdFromJwt(token: string): string {
  const parts = token.split(".");
  if (parts.length !== 3) return "";
  try {
    const payloadStr = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed = JSON.parse(payloadStr) as Record<string, unknown>;
    const uid = parsed.userId || parsed._id || parsed.id || parsed.sub;
    return typeof uid === "string" ? uid : "";
  } catch {
    return "";
  }
}

function buildUpstreamHeaders(req: Request): Record<string, string> {
  const apiKey =
    process.env.NEXT_PUBLIC_API_KEY ||
    req.headers.get(REQUEST_HEADER_API_KEY) ||
    NEXT_PUBLIC_API_KEY;

  const cookies = parseAuthCookies(req);
  const rawAuthorization =
    req.headers.get("authorization") ||
    req.headers.get(REQUEST_HEADER_AUTH_KEY) ||
    cookies.accessToken ||
    "";
  const cleanAuthorization = rawAuthorization
    .replace(/^Bearer\s+/i, "")
    .split(",")[0]
    .trim();

  const headerClientId =
    req.headers.get(REQUEST_HEADER_CLIENT_ID) || cookies.clientId || "";
  const jwtClientId = cleanAuthorization
    ? extractUserIdFromJwt(cleanAuthorization)
    : "";
  const clientId = jwtClientId || headerClientId;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    [REQUEST_HEADER_API_KEY]: apiKey,
  };

  if (cleanAuthorization) {
    headers["authorization"] = cleanAuthorization;
  }

  if (clientId) {
    headers[REQUEST_HEADER_CLIENT_ID] = clientId;
  }

  return headers;
}

export async function GET(req: Request): Promise<Response> {
  try {
    const { searchParams } = new URL(req.url);
    const queryObj: Record<string, unknown> = {};
    searchParams.forEach((val, key) => {
      queryObj[key] = val === "false" ? false : val === "true" ? true : val;
    });

    const upstreamUrl = `${API_NEXT}/v1/api/brand/all/list`;
    const headers = buildUpstreamHeaders(req);

    try {
      const { data } = await axios.get(upstreamUrl, {
        headers,
        params: queryObj,
        timeout: 15000,
      });
      return NextResponse.json(data);
    } catch (getErr: unknown) {
      const status = (getErr as { response?: { status?: number } })?.response?.status;
      if (status === 405) {
        const { data } = await axios.post(upstreamUrl, queryObj, {
          headers,
          timeout: 15000,
        });
        return NextResponse.json(data);
      }
      throw getErr;
    }
  } catch (error: unknown) {
    const normalized = handleAxiosError(error);
    return NextResponse.json(
      {
        message: normalized.message,
        errors: normalized.errors,
      },
      { status: normalized.status },
    );
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const upstreamUrl = `${API_NEXT}/v1/api/brand/all/list`;
    const headers = buildUpstreamHeaders(req);

    try {
      const { data } = await axios.get(upstreamUrl, {
        headers,
        params: body,
        timeout: 15000,
      });
      return NextResponse.json(data);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 405) {
        const { data } = await axios.post(upstreamUrl, body, {
          headers,
          timeout: 15000,
        });
        return NextResponse.json(data);
      }
      throw err;
    }
  } catch (error: unknown) {
    const normalized = handleAxiosError(error);
    return NextResponse.json(
      {
        message: normalized.message,
        errors: normalized.errors,
      },
      { status: normalized.status },
    );
  }
}
