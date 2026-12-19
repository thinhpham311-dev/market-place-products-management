import { handleAllSpuListRequest } from "@/lib/api/proxy/spuAllList";

export async function GET(req: Request): Promise<Response> {
  return handleAllSpuListRequest(req, "GET");
}

export async function POST(req: Request): Promise<Response> {
  return handleAllSpuListRequest(req, "POST");
}
