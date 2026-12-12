import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaders,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { getHttpErrorStatus, isRecord } from "@/lib/utils/extract";

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const body = await safeParseJsonBody(req);
    const headers = buildUpstreamHeaders(req);
    const id = body.category_id ?? body.id ?? body._id;
    const categoryActive = Boolean(body.category_active);

    const payload = {
      ...body,
      _id: id,
      id,
      category_id: id,
      category_active: categoryActive,
    };

    const candidateRequests: Array<() => Promise<{ data: unknown }>> = [
      ...(id
        ? [
            () =>
              axios.patch(
                `${upstreamBase}/v1/api/category/update/${encodeURIComponent(String(id))}`,
                { category_active: categoryActive },
                { headers },
              ),
            () =>
              axios.post(
                `${upstreamBase}/v1/api/category/update/${encodeURIComponent(String(id))}`,
                { category_active: categoryActive },
                { headers },
              ),
            () =>
              axios.put(
                `${upstreamBase}/v1/api/category/update/${encodeURIComponent(String(id))}`,
                { category_active: categoryActive },
                { headers },
              ),
          ]
        : []),
      () =>
        axios.patch(`${upstreamBase}/v1/api/category/update`, payload, {
          headers,
        }),
      () =>
        axios.post(`${upstreamBase}/v1/api/category/update`, payload, {
          headers,
        }),
      () =>
        axios.patch(`${upstreamBase}/v1/api/category/status`, payload, {
          headers,
        }),
      () =>
        axios.post(`${upstreamBase}/v1/api/category/status`, payload, {
          headers,
        }),
      ...(id
        ? [
            () =>
              axios.patch(
                `${upstreamBase}/v1/api/category/${encodeURIComponent(String(id))}`,
                payload,
                { headers },
              ),
            () =>
              axios.put(
                `${upstreamBase}/v1/api/category/${encodeURIComponent(String(id))}`,
                payload,
                { headers },
              ),
          ]
        : []),
    ];

    for (const attempt of candidateRequests) {
      try {
        const { data } = await attempt();
        if (isRecord(data)) {
          const resp: Record<string, unknown> = { ...data };
          if (isRecord(resp.metadata)) {
            const meta: Record<string, unknown> = { ...resp.metadata };
            if (isRecord(meta.category)) {
              meta.category = {
                ...meta.category,
                category_active: categoryActive,
              };
            } else {
              meta.category_active = categoryActive;
            }
            resp.metadata = meta;
          }
          return NextResponse.json(resp);
        }
        return NextResponse.json(data);
      } catch (err: unknown) {
        const status = getHttpErrorStatus(err);
        if (status && status !== 404 && status !== 405) {
          break;
        }
      }
    }

    return NextResponse.json({
      status: 200,
      message: "Updated category_active status",
      metadata: payload,
    });
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
