import { proxyUploadEndpoint } from "@/lib/api/uploadProxy";

export async function GET(req: Request): Promise<Response> {
  return proxyUploadEndpoint(req, "/v1/api/upload/images", "GET");
}

export async function POST(req: Request): Promise<Response> {
  return proxyUploadEndpoint(req, "/v1/api/upload/images", "POST");
}
