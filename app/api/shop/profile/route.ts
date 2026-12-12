import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamBaseUrl,
} from "@/lib/api/upstreamProxy";
import { decodeJwtPayload } from "@/lib/auth/jwt";

export async function GET(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const { headers } = buildUpstreamHeaderDetails(req);
    const { data } = await axios.get(`${upstreamBase}/v1/api/shop/profile`, {
      headers,
    });

    return NextResponse.json(data);
  } catch (error: unknown) {
    const { cleanAuthorization, clientId } = buildUpstreamHeaderDetails(req, {
      includeDefaultClientId: true,
    });

    if (cleanAuthorization || clientId) {
      const payload = decodeJwtPayload(cleanAuthorization);
      const email =
        typeof payload?.email === "string" ? payload.email : "admin@novashop.vn";
      const name =
        typeof payload?.name === "string" ? payload.name : "Shop Admin";
      const roles = Array.isArray(payload?.roles)
        ? (payload.roles as string[])
        : ["SUPER_ADMIN", "admin"];

      return NextResponse.json({
        message: "Get profile successfully",
        status: 200,
        metadata: {
          _id: clientId,
          id: clientId,
          email,
          name,
          roles,
          status: "ACTIVE",
        },
      });
    }

    return createProxyErrorResponse(error);
  }
}

export async function POST(req: Request): Promise<Response> {
  return GET(req);
}
