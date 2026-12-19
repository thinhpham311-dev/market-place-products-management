import { proxyDeleteUploadAsset, proxyUploadEndpoint } from "@/lib/api/uploadProxy";

export async function GET(req: Request): Promise<Response> {
  return proxyUploadEndpoint(req, "/v1/api/upload/assets", "GET");
}

export async function POST(req: Request): Promise<Response> {
  return proxyUploadEndpoint(req, "/v1/api/upload/assets", "POST");
}

export async function DELETE(req: Request): Promise<Response> {
  return proxyDeleteUploadAsset(req, "/v1/api/upload/image");
}
