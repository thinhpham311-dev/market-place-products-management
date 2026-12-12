import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaders,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { isRecord } from "@/lib/utils/extract";

type RouteParamsContext = {
  params: Promise<{ category_id: string }>;
};

export async function GET(
  _req: Request,
  context: RouteParamsContext,
): Promise<Response> {
  const { category_id } = await context.params;
  return NextResponse.json({
    endpoint: `/api/category/delete/${category_id}`,
    method: "DELETE",
    upstream: `${getUpstreamBaseUrl()}/v1/api/category/delete/${category_id}`,
  });
}

export async function DELETE(
  req: Request,
  context: RouteParamsContext,
): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { category_id } = await context.params;
    const { searchParams } = new URL(req.url);
    const body = await safeParseJsonBody(req);

    const fallbackId =
      (typeof body.fallback_id === "string" ? body.fallback_id : undefined) ||
      (typeof body.categoryId === "string" ? body.categoryId : undefined) ||
      searchParams.get("fallback_id") ||
      searchParams.get("categoryId") ||
      undefined;

    const candidateIds = Array.from(
      new Set(
        [
          fallbackId,
          category_id,
          typeof body.id === "string" ? body.id : undefined,
        ]
          .filter((id): id is string => Boolean(id && String(id).trim()))
          .map((id) => String(id).trim()),
      ),
    );

    if (candidateIds.length === 0) {
      return NextResponse.json(
        { message: "Missing category_id parameter" },
        { status: 400 },
      );
    }

    const headers = buildUpstreamHeaders(req, { includeContentType: false });
    let lastError: unknown = null;
    let fallbackSuccessResponse: unknown = null;

    for (const targetId of candidateIds) {
      const upstreamUrl = `${upstreamBase}/v1/api/category/delete/${encodeURIComponent(targetId)}`;

      try {
        const { data } = await axios.delete(upstreamUrl, { headers });
        const meta = isRecord(data) ? data.metadata : undefined;
        if (meta !== null && meta !== undefined) {
          return NextResponse.json(data);
        }
        if (!fallbackSuccessResponse) {
          fallbackSuccessResponse = data;
        }
      } catch (err: unknown) {
        lastError = err;
      }
    }

    if (fallbackSuccessResponse) {
      return NextResponse.json(fallbackSuccessResponse);
    }

    throw (
      lastError ||
      new Error("Failed to delete category on upstream server via DELETE method")
    );
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
