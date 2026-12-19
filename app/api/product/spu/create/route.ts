import axios from "axios";
import { NextResponse } from "next/server";
import {
  buildAdminHeaders,
  buildUpstreamHeaderDetails,
  createMisconfiguredResponse,
  getUpstreamAdminAuth,
  getUpstreamBaseUrl,
  safeParseJsonBody,
} from "@/lib/api/upstreamProxy";
import { handleAxiosError } from "@/lib/http/handleAxiosError";
import {
  getHttpErrorStatus,
  isRecord,
  OBJECT_ID_REGEX,
} from "@/lib/utils/extract";
import { DEFAULT_SPU_VARIATION_IMAGE } from "@/services/ProductService";

interface BaseSpuPayload {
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

interface SanitizedSpuPayload extends BaseSpuPayload {
  product_images?: string[];
}

function stripOptionalImages(payload: SanitizedSpuPayload): BaseSpuPayload {
  const { product_images: _omitted, ...strictPayload } = payload;
  void _omitted;
  return strictPayload;
}

function sanitizeSpuPayload(body: Record<string, unknown>): SanitizedSpuPayload {
  const productName =
    typeof body.product_name === "string" && body.product_name.trim()
      ? body.product_name.trim()
      : typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : `Sản phẩm SPU ${Date.now().toString().slice(-4)}`;

  const isValidImgUrl = (val: unknown): val is string => {
    if (typeof val !== "string") return false;
    const t = val.trim();
    if (!t || t === "product_thumb" || t.includes("undefined")) return false;
    return (
      t.startsWith("http://") ||
      t.startsWith("https://") ||
      t.startsWith("/") ||
      t.startsWith("data:image/")
    );
  };

  const rawImagesList: unknown[] = Array.isArray(body.product_images)
    ? body.product_images
    : Array.isArray(body.images)
      ? body.images
      : [];
  const validGalleryImages = Array.from(
    new Set(rawImagesList.filter(isValidImgUrl).map((u) => u.trim())),
  );
  const realGalleryImages = validGalleryImages.filter(
    (u) => u !== DEFAULT_SPU_VARIATION_IMAGE,
  );

  const rawThumb =
    typeof body.product_thumb === "string" && body.product_thumb.trim()
      ? body.product_thumb.trim()
      : typeof body.thumbnail === "string" && body.thumbnail.trim()
        ? body.thumbnail.trim()
        : "";
  const hasRealThumb =
    isValidImgUrl(rawThumb) && rawThumb !== DEFAULT_SPU_VARIATION_IMAGE;

  const productThumb = hasRealThumb
    ? rawThumb
    : realGalleryImages[0] ||
      (isValidImgUrl(rawThumb) ? rawThumb : "") ||
      validGalleryImages[0] ||
      DEFAULT_SPU_VARIATION_IMAGE;

  const productImages = Array.from(
    new Set(
      [
        productThumb,
        ...(realGalleryImages.length > 0 ? realGalleryImages : validGalleryImages),
      ].filter(isValidImgUrl),
    ),
  );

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
    ...(productImages.length > 0 ? { product_images: productImages } : {}),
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

function extractRawError(err: unknown): { status: number; rawMessage: string } {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status || 500;
    const data = err.response?.data;
    const rawMsg =
      (isRecord(data) && typeof data.message === "string" && data.message.trim()) ||
      (isRecord(data) && typeof data.error === "string" && data.error.trim()) ||
      (typeof data === "string" && data.trim()) ||
      err.message ||
      `HTTP ${status}`;
    return { status, rawMessage: rawMsg };
  }
  if (err instanceof Error) {
    return { status: 500, rawMessage: err.message };
  }
  return { status: 500, rawMessage: "Unknown error" };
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
    const { headers: initialHeaders, cleanAuthorization, apiKey } =
      buildUpstreamHeaderDetails(req, { includeDefaultClientId: true });

    let currentHeaders: Record<string, string> = { ...initialHeaders };
    const upstreamUrl = `${upstreamBase}/v1/api/product/spu/create`;

    const executePostWithSchemaFallback = async (
      headersToUse: Record<string, string>,
      dataToPost: SanitizedSpuPayload,
    ): Promise<unknown> => {
      try {
        const res = await axios.post(upstreamUrl, dataToPost, {
          headers: headersToUse,
          timeout: 10000,
        });
        return res.data;
      } catch (err: unknown) {
        const status = getHttpErrorStatus(err);
        // If backend uses strict Joi/Zod schema that rejects unknown `product_images`,
        // retry with the strict 9-field SPU payload (preserving Cloudinary URL in `product_thumb`)
        if (
          dataToPost.product_images &&
          (status === 400 || status === 422 || status === 500)
        ) {
          const strictRes = await axios.post(
            upstreamUrl,
            stripOptionalImages(dataToPost),
            { headers: headersToUse, timeout: 10000 },
          );
          return strictRes.data;
        }
        throw err;
      }
    };

    let responseData: unknown = null;
    let lastError: unknown = null;

    try {
      responseData = await executePostWithSchemaFallback(currentHeaders, payload);
    } catch (err: unknown) {
      lastError = err;
      const status = getHttpErrorStatus(err);

      if (
        status === 401 ||
        status === 403 ||
        status === 500 ||
        !currentHeaders["authorization"]
      ) {
        const retryHeaderVariants: Array<Record<string, string>> = [];
        if (cleanAuthorization) {
          retryHeaderVariants.push({
            ...initialHeaders,
            authorization: `Bearer ${cleanAuthorization}`,
          });
        }
        const upstreamAuth = await getUpstreamAdminAuth(true);
        if (upstreamAuth) {
          const adminHeaders = buildAdminHeaders(apiKey, upstreamAuth);
          retryHeaderVariants.push(adminHeaders, {
            ...adminHeaders,
            authorization: `Bearer ${upstreamAuth.accessToken}`,
          });
        }

        for (const headersToTry of retryHeaderVariants) {
          try {
            responseData = await executePostWithSchemaFallback(
              headersToTry,
              payload,
            );
            currentHeaders = headersToTry;
            lastError = null;
            break;
          } catch (retryErr: unknown) {
            lastError = retryErr;
            if (isDuplicateError(retryErr)) {
              currentHeaders = headersToTry;
              break;
            }
          }
        }
      }

      if (lastError && isDuplicateError(lastError)) {
        payload = {
          ...payload,
          product_name: `${payload.product_name} - ${Date.now().toString().slice(-4)}`,
        };
        try {
          responseData = await executePostWithSchemaFallback(
            currentHeaders,
            payload,
          );
          lastError = null;
        } catch (slugErr: unknown) {
          lastError = slugErr;
        }
      }
    }

    if (responseData) {
      return NextResponse.json(responseData);
    }

    const normalized = handleAxiosError(lastError);
    const detail = extractRawError(lastError);
    return NextResponse.json(
      {
        message: normalized.message,
        rawMessage: detail.rawMessage,
        upstreamStatus: detail.status,
        upstreamPath: "/v1/api/product/spu/create",
        errors: normalized.errors ?? {
          upstreamPath: "/v1/api/product/spu/create",
          upstreamStatus: detail.status,
          rawMessage: detail.rawMessage,
        },
      },
      { status: normalized.status },
    );
  } catch (error: unknown) {
    const normalized = handleAxiosError(error);
    const detail = extractRawError(error);
    return NextResponse.json(
      {
        message: normalized.message,
        rawMessage: detail.rawMessage,
        upstreamStatus: detail.status,
        upstreamPath: "/v1/api/product/spu/create",
        errors: normalized.errors ?? {
          upstreamPath: "/v1/api/product/spu/create",
          upstreamStatus: detail.status,
          rawMessage: detail.rawMessage,
        },
      },
      { status: normalized.status },
    );
  }
}
