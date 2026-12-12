import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  createProxyErrorResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import {
  getHttpErrorStatus,
  isRecord,
  OBJECT_ID_REGEX,
} from "@/lib/utils/extract";
import { DEFAULT_SPU_VARIATION_IMAGE } from "@/services/ProductService";

interface SanitizedSpuPayload {
  product_name: string;
  product_thumb: string;
  product_description: string;
  product_price: number;
  product_brand: string;
  product_category: string[];
  product_attributes: Record<string, unknown>;
  product_variations: Array<{
    label: string;
    value: Array<{ label: string; value: string; image: string }>;
  }>;
  sku_list: Array<{
    sku_tier_idx: number[];
    sku_price: number;
    sku_stock: number;
  }>;
}

function sanitizeSpuPayload(body: Record<string, unknown>): SanitizedSpuPayload {
  const productName =
    typeof body.product_name === "string" && body.product_name.trim()
      ? body.product_name.trim()
      : typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : `Sản phẩm SPU ${Date.now().toString().slice(-4)}`;

  const rawThumb =
    typeof body.product_thumb === "string" && body.product_thumb.trim()
      ? body.product_thumb.trim()
      : typeof body.thumbnail === "string" && body.thumbnail.trim()
        ? body.thumbnail.trim()
        : "";
  const productThumb =
    rawThumb && rawThumb !== "product_thumb" && !rawThumb.includes("undefined")
      ? rawThumb
      : DEFAULT_SPU_VARIATION_IMAGE;

  const productDescription =
    typeof body.product_description === "string" &&
    body.product_description.trim()
      ? body.product_description.trim()
      : typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : `<p>${productName}</p>`;

  const productPrice = Number(body.product_price ?? body.price ?? 50) || 50;
  const productBrand =
    typeof body.product_brand === "string" && body.product_brand.trim()
      ? body.product_brand.trim()
      : typeof body.brand === "string" && body.brand.trim()
        ? body.brand.trim()
        : "131820";

  const rawCategories: unknown[] = Array.isArray(body.product_category)
    ? body.product_category
    : Array.isArray(body.categoryId)
      ? body.categoryId
      : body.categoryId
        ? [body.categoryId]
        : [];

  const productCategory = rawCategories
    .map((c) => {
      if (typeof c === "string") return c.trim();
      if (isRecord(c)) return String(c._id ?? c.id ?? "").trim();
      return "";
    })
    .filter((id) => OBJECT_ID_REGEX.test(id));

  let productAttributes: Record<string, unknown>;
  if (!isRecord(body.product_attributes)) {
    productAttributes = {
      attribute_id: 200000,
      attribute_value: [{ value_id: 1, name: "Tiêu chuẩn" }],
    };
  } else {
    const rawAttr = body.product_attributes;
    const attrId = Number(rawAttr.attribute_id) || 200000;
    const attrValues =
      Array.isArray(rawAttr.attribute_value) &&
      rawAttr.attribute_value.length > 0
        ? rawAttr.attribute_value.map((v, idx) => {
            const valObj = isRecord(v) ? v : {};
            const nameStr =
              typeof valObj.name === "string" ? valObj.name.trim() : "";
            return {
              value_id: Number(valObj.value_id ?? idx + 1),
              ...(nameStr ? { name: nameStr } : {}),
            };
          })
        : [{ value_id: 1, name: "Tiêu chuẩn" }];

    productAttributes = {
      attribute_id: attrId,
      attribute_value: attrValues,
      ...(typeof rawAttr.name === "string" && rawAttr.name.trim()
        ? { name: rawAttr.name.trim() }
        : {}),
    };
  }

  const productVariations =
    Array.isArray(body.product_variations) && body.product_variations.length > 0
      ? body.product_variations.map((g) => {
          const group = isRecord(g) ? g : {};
          const rawOpts = Array.isArray(group.value) ? group.value : [];
          return {
            label: String(group.label || "Tier").trim(),
            value:
              rawOpts.length > 0
                ? rawOpts.map((opt) => {
                    const o = isRecord(opt) ? opt : {};
                    return {
                      label: String(o.label || "").trim(),
                      value: String(o.value || "").trim(),
                      image: String(
                        o.image || DEFAULT_SPU_VARIATION_IMAGE,
                      ).trim(),
                    };
                  })
                : [
                    {
                      label: "Default",
                      value: "default",
                      image: DEFAULT_SPU_VARIATION_IMAGE,
                    },
                  ],
          };
        })
      : [
          {
            label: "Phân loại",
            value: [
              {
                label: "Tiêu chuẩn",
                value: "standard",
                image: DEFAULT_SPU_VARIATION_IMAGE,
              },
            ],
          },
        ];

  const skuList =
    Array.isArray(body.sku_list) && body.sku_list.length > 0
      ? body.sku_list.map((item) => {
          const s = isRecord(item) ? item : {};
          return {
            sku_tier_idx: Array.isArray(s.sku_tier_idx)
              ? s.sku_tier_idx.map((n) => Number(n) || 0)
              : [0],
            sku_price: Math.max(Number(s.sku_price) || 0, productPrice || 1),
            sku_stock: Math.max(Number(s.sku_stock) || 0, 0),
          };
        })
      : [
          {
            sku_tier_idx: [0],
            sku_price: Math.max(productPrice, 1),
            sku_stock: 10,
          },
        ];

  return {
    product_name: productName,
    product_thumb: productThumb,
    product_description: productDescription,
    product_price: productPrice,
    product_brand: productBrand,
    product_category: productCategory,
    product_attributes: productAttributes,
    product_variations: productVariations,
    sku_list: skuList,
  };
}

function isDuplicateError(err: unknown): boolean {
  if (!isRecord(err) || !isRecord(err.response)) return false;
  if (err.response.status === 409) return true;
  const data = isRecord(err.response.data) ? err.response.data : null;
  const msg = typeof data?.message === "string" ? data.message : "";
  return msg.includes("E11000") || msg.toLowerCase().includes("duplicate");
}

export async function GET(): Promise<Response> {
  return NextResponse.json({
    endpoint: "/api/product/spu/create",
    method: "POST",
    upstream: `${getUpstreamBaseUrl()}/v1/api/product/spu/create`,
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    const upstreamBase = getUpstreamBaseUrl();
    if (!upstreamBase) return createMisconfiguredResponse();

    const rawBody = await safeParseJsonBody(req);
    let payload = sanitizeSpuPayload(rawBody);
    const { headers: initialHeaders, apiKey } = buildUpstreamHeaderDetails(
      req,
      { includeDefaultClientId: true },
    );

    let currentHeaders: Record<string, string> = { ...initialHeaders };
    const upstreamUrl = `${upstreamBase}/v1/api/product/spu/create`;

    const executePost = (
      headersToUse: Record<string, string>,
      dataToPost: SanitizedSpuPayload,
    ) => axios.post(upstreamUrl, dataToPost, { headers: headersToUse, timeout: 10000 });

    let responseData: unknown = null;
    let lastError: unknown = null;

    try {
      const res = await executePost(currentHeaders, payload);
      responseData = res.data;
    } catch (err: unknown) {
      lastError = err;
      const status = getHttpErrorStatus(err);

      if (status === 401 || status === 403 || !currentHeaders["authorization"]) {
        const upstreamAuth = await getUpstreamAdminAuth(true);
        if (upstreamAuth) {
          currentHeaders = buildAdminHeaders(apiKey, upstreamAuth);
          try {
            const retryRes = await executePost(currentHeaders, payload);
            responseData = retryRes.data;
            lastError = null;
          } catch (retryErr: unknown) {
            lastError = retryErr;
          }
        }
      }

      if (lastError && isDuplicateError(lastError)) {
        payload = {
          ...payload,
          product_name: `${payload.product_name} - ${Date.now().toString().slice(-4)}`,
        };
        try {
          const retrySlugRes = await executePost(currentHeaders, payload);
          responseData = retrySlugRes.data;
          lastError = null;
        } catch (slugErr: unknown) {
          lastError = slugErr;
        }
      }
    }

    if (responseData) {
      return NextResponse.json(responseData);
    }

    return createProxyErrorResponse(lastError);
  } catch (error: unknown) {
    return createProxyErrorResponse(error);
  }
}
