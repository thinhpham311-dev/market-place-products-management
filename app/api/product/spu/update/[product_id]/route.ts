import { NextResponse } from "next/server";
import {
  getUpstreamBaseUrl,
  handleSpuIdMutation,
} from "@/lib/api/upstreamProxy";

type RouteParamsContext = {
  params: Promise<{ product_id: string }>;
};

export async function GET(
  _req: Request,
  context: RouteParamsContext,
): Promise<Response> {
  const { product_id } = await context.params;
  return NextResponse.json({
    endpoint: `/api/product/spu/update/${product_id}`,
    methods: ["PATCH", "PUT", "POST"],
    upstream: `${getUpstreamBaseUrl()}/v1/api/product/spu/update/${product_id}`,
  });
}

async function handleUpdate(req: Request, context: RouteParamsContext) {
  const { product_id } = await context.params;
  return handleSpuIdMutation({
    req,
    productId: product_id,
    upstreamPathPrefix: "/v1/api/product/spu/update",
    defaultMethodOrder: ["patch", "put", "post"],
    sendIdInBody: true,
  });
}

export const PATCH = handleUpdate;
export const PUT = handleUpdate;
export const POST = handleUpdate;
