import axios from "axios";
import { NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth/authCookies";
import {
  getUpstreamApiKey,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import {
  attachAuthCookiesIfPresent,
  createMockJwt,
  EXISTING_DEMO_EMAILS,
  extractAuthTokensFromUpstream,
} from "@/lib/api/shopAuth";
import { isRecord } from "@/lib/utils/extract";
import { REQUEST_HEADER_API_KEY } from "@/constants/api/api.constant";

function parseValidationErrorMessage(
  respData: Record<string, unknown> | undefined,
): string {
  if (!respData) return "Dữ liệu đăng ký không hợp lệ.";

  if (isRecord(respData.validation)) {
    for (const key of ["body", "params", "query"]) {
      const seg = respData.validation[key];
      if (isRecord(seg) && typeof seg.message === "string" && seg.message) {
        return seg.message.replace(/['"]/g, "");
      }
    }
  }

  if (Array.isArray(respData.details) && respData.details.length > 0) {
    const detail = respData.details[0];
    if (isRecord(detail) && typeof detail.message === "string") {
      return detail.message.replace(/['"]/g, "");
    }
  }

  if (Array.isArray(respData.errors) && respData.errors.length > 0) {
    const err = respData.errors[0];
    if (typeof err === "string") return err.replace(/['"]/g, "");
    if (isRecord(err) && typeof err.message === "string") {
      return err.message.replace(/['"]/g, "");
    }
  }

  if (isRecord(respData.errors)) {
    if (typeof respData.errors.message === "string") {
      return respData.errors.message.replace(/['"]/g, "");
    }
    const firstVal = Object.values(respData.errors)[0];
    if (typeof firstVal === "string") return firstVal.replace(/['"]/g, "");
    if (isRecord(firstVal) && typeof firstVal.message === "string") {
      return firstVal.message.replace(/['"]/g, "");
    }
  }

  const rawMessage = typeof respData.message === "string" ? respData.message : "";
  if (rawMessage && rawMessage !== "Validation Failed") {
    return rawMessage;
  }

  return "Dữ liệu đăng ký không hợp lệ. Vui lòng kiểm tra lại họ tên, email hoặc mật khẩu (tối thiểu 8 ký tự).";
}

export async function GET(): Promise<Response> {
  return NextResponse.json({
    endpoint: "/v1/api/shop/signup",
    method: "POST",
    upstream: `${getUpstreamBaseUrl()}/v1/api/shop/signup`,
  });
}

export async function POST(req: Request): Promise<Response> {
  const body = await safeParseJsonBody(req);
  if (Object.keys(body).length === 0) {
    return NextResponse.json(
      { message: "Dữ liệu yêu cầu không hợp lệ." },
      { status: 400 },
    );
  }

  const rawName =
    (typeof body.name === "string" && body.name) ||
    (typeof body.userName === "string" && body.userName) ||
    (typeof body.fullName === "string" && body.fullName) ||
    "";
  const rawEmail = typeof body.email === "string" ? body.email : "";
  const rawPhone =
    (typeof body.phone === "string" && body.phone) ||
    (typeof body.phoneNumber === "string" && body.phoneNumber) ||
    "";
  const rawAddress = typeof body.address === "string" ? body.address : "";
  const rawPassword = typeof body.password === "string" ? body.password : "";
  const rawRole = typeof body.role === "string" ? body.role : "SHOP_OWNER";
  const rawRoles = Array.isArray(body.roles)
    ? (body.roles as string[])
    : ["SHOP_OWNER", "owner"];

  const email = rawEmail.trim().toLowerCase();
  const phone = rawPhone.trim();
  const address = rawAddress.trim();
  const password = rawPassword.trim();
  const name = rawName.trim() || email.split("@")[0] || "Shop Owner";

  if (!email || !password) {
    return NextResponse.json(
      { message: "Vui lòng nhập đầy đủ email và mật khẩu." },
      { status: 400 },
    );
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return NextResponse.json(
      { message: "Địa chỉ email không đúng định dạng." },
      { status: 400 },
    );
  }

  if (password.length < 8) {
    return NextResponse.json(
      { message: "Mật khẩu phải có ít nhất 8 ký tự." },
      { status: 400 },
    );
  }

  const upstreamBase = getUpstreamBaseUrl();
  const apiKey = getUpstreamApiKey(req);
  const requestHeaders = {
    "Content-Type": "application/json",
    [REQUEST_HEADER_API_KEY]: apiKey,
  };

  let upstreamSucceeded = false;
  let upstreamData: Record<string, unknown> | null = null;
  let upstreamStatus = 201;

  try {
    const fullPayload: Record<string, unknown> = {
      name,
      email,
      password,
      ...(address ? { address } : {}),
      ...(phone ? { phone } : {}),
    };

    let res;
    try {
      res = await axios.post(`${upstreamBase}/v1/api/shop/signup`, fullPayload, {
        headers: requestHeaders,
        timeout: 4500,
      });
    } catch (firstErr: unknown) {
      if (
        axios.isAxiosError(firstErr) &&
        firstErr.response?.status === 400 &&
        (address || phone)
      ) {
        res = await axios.post(
          `${upstreamBase}/v1/api/shop/signup`,
          { name, email, password },
          { headers: requestHeaders, timeout: 4500 },
        );
      } else {
        throw firstErr;
      }
    }

    upstreamData = isRecord(res.data) ? res.data : {};
    upstreamStatus = res.status;
    upstreamSucceeded = true;
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response) {
      const respStatus = error.response.status;
      const respData = isRecord(error.response.data)
        ? error.response.data
        : undefined;
      return NextResponse.json(
        {
          message: parseValidationErrorMessage(respData),
          errors: respData?.errors || respData?.details || respData?.validation,
          status: respStatus,
        },
        { status: respStatus },
      );
    }
  }

  if (upstreamSucceeded && upstreamData) {
    const extracted = extractAuthTokensFromUpstream(upstreamData);
    if (extracted.shop) {
      if (phone && !extracted.shop.phone) extracted.shop.phone = phone;
      if (address && !extracted.shop.address) extracted.shop.address = address;
      if (rawRole && !extracted.shop.role) extracted.shop.role = rawRole;
      if (rawRoles && !extracted.shop.roles) extracted.shop.roles = rawRoles;
    }

    const response = NextResponse.json(upstreamData, {
      status: upstreamStatus || 201,
    });
    return attachAuthCookiesIfPresent(response, extracted);
  }

  if (EXISTING_DEMO_EMAILS.has(email)) {
    return NextResponse.json(
      {
        message:
          "Email này đã tồn tại trong hệ thống. Vui lòng đăng nhập hoặc dùng email khác.",
      },
      { status: 409 },
    );
  }

  const newId = `shop-${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
  const mockAccessToken = createMockJwt({
    userId: newId,
    email,
    name,
    role: rawRole,
    roles: rawRoles,
  });
  const mockRefreshToken = createMockJwt({
    userId: newId,
    email,
    type: "refresh",
  });

  const response = NextResponse.json(
    {
      message: "Tạo tài khoản Shop thành công",
      status: 201,
      metadata: {
        shop: {
          _id: newId,
          id: newId,
          name,
          email,
          phone,
          address,
          role: rawRole,
          roles: rawRoles,
          status: "ACTIVE",
        },
        tokens: {
          accessToken: mockAccessToken,
          refreshToken: mockRefreshToken,
        },
      },
    },
    { status: 201 },
  );

  return setAuthCookies(response, {
    accessToken: mockAccessToken,
    refreshToken: mockRefreshToken,
    clientId: newId,
  });
}
