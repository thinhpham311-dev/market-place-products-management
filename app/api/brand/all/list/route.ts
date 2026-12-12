import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaders,
  createProxyErrorResponse,
  getUpstreamBaseUrl,
  parseSearchParamsObject,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { getHttpErrorStatus } from "@/lib/utils/extract";

async function proxyBrandList(
  req: Request,
  params: Record<string, unknown>,
): Promise<Response> {
  try {
    const upstreamUrl = `${getUpstreamBaseUrl()}/v1/api/brand/all/list`;
    const headers = buildUpstreamHeaders(req);

    try {
      const { data } = await axios.get(upstreamUrl, {
        headers,
        params,
        timeout: 15000,
      });
      return NextResponse.json(data);
    } catch (getErr: unknown) {
      if (getHttpErrorStatus(getErr) === 405) {
        const { data } = await axios.post(upstreamUrl, params, {
          headers,
          timeout: 15000,
        });
        return NextResponse.json(data);
      }
      throw getErr;
    }
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

export async function GET(req: Request): Promise<Response> {
  const { queryObj } = parseSearchParamsObject(req.url);
  return proxyBrandList(req, queryObj);
}

export async function POST(req: Request): Promise<Response> {
  const body = await safeParseJsonBody(req);
  return proxyBrandList(req, body);
}
