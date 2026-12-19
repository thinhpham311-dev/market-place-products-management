import { proxyDeleteUploadAsset } from "@/lib/api/uploadProxy";

export async function DELETE(req: Request): Promise<Response> {
  return proxyDeleteUploadAsset(req, "/v1/api/upload/image");
}

export async function POST(req: Request): Promise<Response> {
  return proxyDeleteUploadAsset(req, "/v1/api/upload/image");
}
