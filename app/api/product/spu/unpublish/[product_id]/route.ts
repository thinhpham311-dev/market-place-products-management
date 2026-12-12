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
    endpoint: `/api/product/spu/unpublish/${product_id}`,
    methods: ["POST", "PATCH", "PUT"],
    upstream: `${getUpstreamBaseUrl()}/v1/api/product/spu/unpublish/${product_id}`,
  });
}

async function handleUnpublish(req: Request, context: RouteParamsContext) {
  const { product_id } = await context.params;
  return handleSpuIdMutation({
    req,
    productId: product_id,
    upstreamPathPrefix: "/v1/api/product/spu/unpublish",
    defaultMethodOrder: ["post", "patch", "put"],
  });
}

export const POST = handleUnpublish;
export const PATCH = handleUnpublish;
export const PUT = handleUnpublish;
