import axios, { Method } from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaders,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamBaseUrl,
  parseSearchParamsObject,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";

export const dynamic = "force-dynamic";

type WarehouseRouteContext = {
  params: Promise<{ path?: string[] }>;
};

async function forwardWarehouseRequest(
  req: Request,
  context: WarehouseRouteContext,
): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { path = [] } = await context.params;
    const encodedPath = path
      .filter((segment) => Boolean(segment && segment.trim()))
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    const { queryString } = parseSearchParamsObject(req.url);
    const basePath = `${upstreamBase}/v1/api/warehouse${encodedPath ? `/${encodedPath}` : ""}`;
    const targetUrl = queryString ? `${basePath}?${queryString}` : basePath;

    const method = req.method.toUpperCase() as Method;
    const hasBody = method !== "GET" && method !== "HEAD";
    const body = hasBody ? await safeParseJsonBody(req) : undefined;
    const headers = buildUpstreamHeaders(req, {
      includeContentType: hasBody,
      includeDefaultClientId: true,
    });

    const response = await axios({
      url: targetUrl,
      method,
      headers,
      ...(hasBody ? { data: body } : {}),
      timeout: 15000,
    });

    return NextResponse.json(response.data, {
      status: response.status || 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}

export async function GET(
  req: Request,
  context: WarehouseRouteContext,
): Promise<Response> {
  return forwardWarehouseRequest(req, context);
}

export async function POST(
  req: Request,
  context: WarehouseRouteContext,
): Promise<Response> {
  return forwardWarehouseRequest(req, context);
}

export async function PATCH(
  req: Request,
  context: WarehouseRouteContext,
): Promise<Response> {
  return forwardWarehouseRequest(req, context);
}

export async function PUT(
  req: Request,
  context: WarehouseRouteContext,
): Promise<Response> {
  return forwardWarehouseRequest(req, context);
}

export async function DELETE(
  req: Request,
  context: WarehouseRouteContext,
): Promise<Response> {
  return forwardWarehouseRequest(req, context);
}
