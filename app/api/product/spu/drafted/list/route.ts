import { handleSpuListRequest } from "@/lib/api/upstreamProxy";

export async function GET(req: Request): Promise<Response> {
  return handleSpuListRequest({
    req,
    method: "GET",
    upstreamPath: "/v1/api/product/spu/drafted/list",
    includePublicAllFallback: false,
    emptyMessage: "Get list drafted successfully",
  });
}

export async function POST(req: Request): Promise<Response> {
  return handleSpuListRequest({
    req,
    method: "POST",
    upstreamPath: "/v1/api/product/spu/drafted/list",
    includePublicAllFallback: false,
    requireNonEmptyInitialOnPost: true,
    emptyMessage: "Get list drafted successfully",
  });
}
