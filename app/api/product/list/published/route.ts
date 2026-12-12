import axios from "axios";
import { NextResponse } from "next/server";
import {
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamApiKey,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = process.env.NEXT_PUBLIC_BASE_URL || getUpstreamBaseUrl();
    if (!upstreamBase) {
      return createMisconfiguredResponse();
    }

    const { limit, sort, page, search, filter } = await safeParseJsonBody(req);
    const params = new URLSearchParams();
    for (const [key, val] of Object.entries({ limit, sort, page, search, filter })) {
      if (val !== undefined && val !== null) {
        params.set(key, String(val));
      }
    }

    const query = params.toString();
    const { data } = await axios.get(
      `${upstreamBase}/v1/api/product/spu/all/list${query ? `?${query}` : ""}`,
      {
        headers: {
          "Content-Type": "application/json",
          [REQUEST_HEADER_API_KEY]: getUpstreamApiKey(req),
        },
      },
    );

    return NextResponse.json(data);
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
