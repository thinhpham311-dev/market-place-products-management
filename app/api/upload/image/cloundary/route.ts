import { proxyUploadImageByLink } from "@/lib/api/uploadMultipartProxy";

export async function POST(req: Request): Promise<Response> {
  return proxyUploadImageByLink(req);
}
