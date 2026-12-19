import {
  Product,
  SpuProductAttributes,
  SpuSkuItem,
  SpuVariationGroup,
} from "@/types/product";
import {
  extractIdString,
  isRecord,
  OBJECT_ID_REGEX,
  safeExtractString,
} from "@/lib/utils/extract";
import {
  CreateSpuPayload,
  DEFAULT_SPU_VARIATION_IMAGE,
  EXAMPLE_CREATE_SPU_PAYLOAD,
} from "./types";

export function isProductPublished(product: Product): boolean {
  if (product.status === "draft" || product.status === "archived") {
    return false;
  }
  return product.status === "active";
}

export function generateCartesianSkuList(
  variations: SpuVariationGroup[],
  defaultPrice = 50,
  defaultStock = 10,
  existingSkuList?: SpuSkuItem[],
): SpuSkuItem[] {
  const validGroups = variations.filter(
    (g) => g.label.trim() && Array.isArray(g.value) && g.value.length > 0,
  );
  if (validGroups.length === 0) return [];

  const existingMap = new Map<string, SpuSkuItem>();
  if (Array.isArray(existingSkuList)) {
    existingSkuList.forEach((item) => {
      if (Array.isArray(item.sku_tier_idx)) {
        existingMap.set(item.sku_tier_idx.join(","), item);
      }
    });
  }

  const combinations: number[][] = [];
  const buildCombinations = (groupIndex: number, currentIndices: number[]) => {
    if (groupIndex === validGroups.length) {
      combinations.push(currentIndices);
      return;
    }
    const groupOptions = validGroups[groupIndex].value;
    for (let i = 0; i < groupOptions.length; i++) {
      buildCombinations(groupIndex + 1, [...currentIndices, i]);
    }
  };
  buildCombinations(0, []);

  return combinations.map((tierIdx) => {
    const existing = existingMap.get(tierIdx.join(","));
    return {
      sku_tier_idx: tierIdx,
      sku_price: existing
        ? Number(existing.sku_price)
        : Number(defaultPrice) || 0,
      sku_stock: existing
        ? Number(existing.sku_stock)
        : Number(defaultStock) || 0,
    };
  });
}

function buildAttributesPayload(
  rawAttr?: SpuProductAttributes,
): SpuProductAttributes {
  const defaultAttrs: SpuProductAttributes = {
    attribute_id: 200000,
    attribute_value: [{ value_id: 1, name: "Tiêu chuẩn" }],
    items: [],
  };
  if (!rawAttr) return defaultAttrs;

  if (
    typeof rawAttr.attribute_id === "number" &&
    Array.isArray(rawAttr.attribute_value)
  ) {
    const mappedValues = rawAttr.attribute_value.map((v) => ({
      value_id: Number(v.value_id),
      ...(v.name ? { name: safeExtractString(v.name, "") } : {}),
    }));
    return {
      attribute_id: Number(rawAttr.attribute_id),
      attribute_value:
        mappedValues.length > 0
          ? mappedValues
          : [{ value_id: 1, name: "Tiêu chuẩn" }],
      ...(rawAttr.name
        ? { name: safeExtractString(rawAttr.name, "") }
        : {}),
      ...(Array.isArray(rawAttr.items) ? { items: rawAttr.items } : {}),
    };
  }

  if (Array.isArray(rawAttr.items) && rawAttr.items.length > 0) {
    const first = rawAttr.items[0];
    const mappedValues = Array.isArray(first.attribute_value)
      ? first.attribute_value.map((v) => ({
          value_id: Number(v.value_id),
          ...(v.name ? { name: safeExtractString(v.name, "") } : {}),
        }))
      : [];
    return {
      attribute_id: Number(first.attribute_id) || 200000,
      ...(first.name ? { name: safeExtractString(first.name, "") } : {}),
      attribute_value:
        mappedValues.length > 0
          ? mappedValues
          : [{ value_id: 1, name: "Tiêu chuẩn" }],
      items: rawAttr.items,
    };
  }

  return defaultAttrs;
}

function isValidImageUrl(val: unknown): val is string {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (
    !trimmed ||
    trimmed === "product_thumb" ||
    trimmed.includes("undefined")
  ) {
    return false;
  }
  return (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:image/")
  );
}

export function buildCreateSpuPayload(
  product: Partial<Product>,
): CreateSpuPayload {
  const price = Number(product.price) || 0;
  const stock = Number(product.stock) || 10;

  const product_variations: SpuVariationGroup[] =
    Array.isArray(product.product_variations) &&
    product.product_variations.length > 0
      ? product.product_variations.map((g) => ({
          label: safeExtractString(g.label, "Tier"),
          value: Array.isArray(g.value)
            ? g.value.map((opt) => ({
                label: safeExtractString(opt.label, ""),
                value: safeExtractString(opt.value, ""),
                image: safeExtractString(
                  opt.image,
                  DEFAULT_SPU_VARIATION_IMAGE,
                ),
              }))
            : [],
        }))
      : EXAMPLE_CREATE_SPU_PAYLOAD.product_variations;

  const sku_list: SpuSkuItem[] =
    Array.isArray(product.sku_list) && product.sku_list.length > 0
      ? product.sku_list.map((item) => ({
          sku_tier_idx: Array.isArray(item.sku_tier_idx)
            ? item.sku_tier_idx.map((n) => Number(n) || 0)
            : [0],
          sku_price: Math.max(Number(item.sku_price) || 0, price || 1),
          sku_stock: Math.max(Number(item.sku_stock) || 0, 0),
        }))
      : generateCartesianSkuList(
          product_variations,
          price || 50,
          stock || 10,
        );

  const rawCatList: unknown[] = Array.isArray(product.product_category)
    ? product.product_category
    : product.categoryId
      ? [product.categoryId]
      : [];
  const product_category: string[] = rawCatList
    .map((item) => {
      if (item === null || item === undefined) return "";
      if (isRecord(item)) {
        return (
          extractIdString(item) ||
          safeExtractString(item.name ?? item.category_name, "")
        );
      }
      const s = String(item).trim();
      return s === "[object Object]" ? "" : s;
    })
    .filter((s): s is string => Boolean(s && OBJECT_ID_REGEX.test(s)));

  const product_name =
    safeExtractString(product.name, "Sản phẩm SPU mới").trim() ||
    "Sản phẩm SPU mới";

  const rawProductRecord = product as Partial<Product> & Record<string, unknown>;
  const rawImageCandidates: unknown[] = [
    ...(Array.isArray(rawProductRecord.product_images)
      ? rawProductRecord.product_images
      : []),
    ...(Array.isArray(product.images) ? product.images : []),
  ];
  const validGalleryImages = Array.from(
    new Set(
      rawImageCandidates.filter(isValidImageUrl).map((url) => url.trim()),
    ),
  );
  const realGalleryImages = validGalleryImages.filter(
    (url) => url !== DEFAULT_SPU_VARIATION_IMAGE,
  );

  const rawThumb = safeExtractString(
    rawProductRecord.product_thumb ?? product.thumbnail,
    "",
  ).trim();
  const hasRealExplicitThumb =
    isValidImageUrl(rawThumb) && rawThumb !== DEFAULT_SPU_VARIATION_IMAGE;

  const product_thumb = hasRealExplicitThumb
    ? rawThumb
    : realGalleryImages[0] ||
      (isValidImageUrl(rawThumb) ? rawThumb : "") ||
      validGalleryImages[0] ||
      DEFAULT_SPU_VARIATION_IMAGE;

  const mergedImages = Array.from(
    new Set(
      [
        product_thumb,
        ...(realGalleryImages.length > 0
          ? realGalleryImages
          : validGalleryImages),
      ].filter(isValidImageUrl),
    ),
  );
  const product_images =
    mergedImages.length > 0 ? mergedImages : [product_thumb];

  const product_description = (
    safeExtractString(product.description || product.shortDescription, "") ||
    `<p>${product_name}</p>`
  ).trim();

  const rawBrand: unknown = product.product_brand ?? product.brand ?? "131820";
  const product_brand =
    (isRecord(rawBrand)
      ? safeExtractString(
          rawBrand.name ?? rawBrand._id ?? rawBrand.id ?? rawBrand.brand_name,
          "131820",
        )
      : safeExtractString(rawBrand, "131820")
    ).trim() || "131820";

  return {
    product_name,
    product_thumb,
    product_images,
    product_description,
    product_price: price,
    product_brand,
    product_category,
    product_attributes: buildAttributesPayload(product.product_attributes),
    product_variations,
    sku_list,
  };
}

export function buildUpdateSpuPayload(
  product: Partial<Product> & Record<string, unknown>,
): Record<string, unknown> {
  const basePayload = buildCreateSpuPayload(product);
  const primaryId = safeExtractString(
    product.product_id || product.spu_id || product.id || product._id,
    "",
  ).trim();

  return {
    ...basePayload,
    ...(primaryId
      ? {
          product_id: primaryId,
          spu_id: primaryId,
          _id: primaryId,
        }
      : {}),
    ...(product.fallback_id ? { fallback_id: product.fallback_id } : {}),
  };
}

export function resolveSpuTargetIds(productOrId: Product | string): {
  primaryId: string;
  fallbackId?: string;
} {
  if (typeof productOrId !== "object" || productOrId === null) {
    return { primaryId: String(productOrId || "").trim() };
  }

  const primaryId = String(
    productOrId.product_id ||
      productOrId.id ||
      productOrId.spu_id ||
      productOrId.sku ||
      "",
  ).trim();

  const fallbackId = String(
    productOrId.spu_id ||
      productOrId.id ||
      productOrId.product_id ||
      (productOrId.sku && !productOrId.sku.startsWith("SPU-")
        ? productOrId.sku
        : "") ||
      "",
  ).trim();

  return {
    primaryId,
    fallbackId: fallbackId && fallbackId !== primaryId ? fallbackId : undefined,
  };
}

export function buildSpuActionData(
  primaryId: string,
  fallbackId?: string,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    product_id: primaryId,
    ...(fallbackId
      ? { fallback_id: fallbackId, spu_id: fallbackId, _id: fallbackId }
      : {}),
    ...(extra || {}),
  };
}
