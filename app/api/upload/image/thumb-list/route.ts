import { proxyMultipartUpload } from "@/lib/api/uploadMultipartProxy";

export async function POST(req: Request): Promise<Response> {
  return proxyMultipartUpload({
    req,
    upstreamPath: "/v1/api/upload/image/thumb-list",
    fieldName: "files",
    multiple: true,
    fallbackFieldNames: ["file", "images"],
  });
}
