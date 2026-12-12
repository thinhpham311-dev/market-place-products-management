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
    endpoint: `/api/product/spu/publish/${product_id}`,
    methods: ["POST", "PATCH", "PUT"],
    upstream: `${getUpstreamBaseUrl()}/v1/api/product/spu/publish/${product_id}`,
  });
}

async function handlePublish(req: Request, context: RouteParamsContext) {
  const { product_id } = await context.params;
  return handleSpuIdMutation({
    req,
    productId: product_id,
    upstreamPathPrefix: "/v1/api/product/spu/publish",
    defaultMethodOrder: ["post", "patch", "put"],
  });
}

export const POST = handlePublish;
export const PATCH = handlePublish;
export const PUT = handlePublish;
