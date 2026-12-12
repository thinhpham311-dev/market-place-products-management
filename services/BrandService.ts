import ApiService from "./ApiService";
import { getApiKeyHeaders } from "./BaseService";
import { ProductBrand } from "@/types/product";
import {
  extractArrayByKeys,
  extractIdString,
  isRecord,
  safeExtractString,
  slugify,
} from "@/lib/utils/extract";

export const NEXT_BRAND_ALL_LIST_ENDPOINT = "/api/brand/all/list";
export const UPSTREAM_BRAND_ALL_LIST_ENDPOINT = "/v1/api/brand/all/list";

export interface CreateBrandPayload {
  brand_name: string;
  brand_slug?: string;
  brand_description?: string;
  brand_logo?: string;
  brand_active?: boolean;
  priority?: number;
}

export interface UpdateBrandPayload {
  id: string;
  brand_name?: string;
  brand_slug?: string;
  brand_description?: string;
  brand_logo?: string;
  brand_active?: boolean;
  priority?: number;
}

const BRAND_LIST_KEYS = [
  "brands",
  "brand",
  "brandList",
  "brand_list",
  "list",
  "items",
  "docs",
  "results",
  "data",
] as const;

export async function apiGetBrandAllList(params?: Record<string, unknown>) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/brand/all/list",
    method: "get",
    params,
    headers: getApiKeyHeaders(),
  });
}

export function extractBrandArray(
  data: unknown,
): Record<string, unknown>[] | null {
  return extractArrayByKeys(data, BRAND_LIST_KEYS);
}

export function mapRawToBrand(
  raw: Record<string, unknown>,
  idx = 0,
): ProductBrand {
  const rawName = raw.brand_name ?? raw.name ?? raw.title ?? raw.label;
  const name = safeExtractString(rawName, "") || `Thương hiệu #${idx + 1}`;

  const rawSlug = raw.brand_slug ?? raw.slug;
  const extractedSlug = safeExtractString(rawSlug, "");
  const slug =
    (extractedSlug && extractedSlug !== "object-object" ? extractedSlug : "") ||
    slugify(name) ||
    `brand-${idx + 1}`;

  const rawId =
    extractIdString(raw._id) ??
    extractIdString(raw.brand_id) ??
    extractIdString(raw.id) ??
    extractIdString(raw.value) ??
    (slug ? `brand-${slug}` : null);

  const id = rawId || `brand-${idx + 1}`;
  const description = safeExtractString(
    raw.brand_description ?? raw.description,
    "",
  );

  const rawLogo =
    raw.brand_logo ??
    raw.brand_thumb ??
    raw.logo ??
    raw.image ??
    raw.thumb ??
    raw.icon;
  const logo =
    typeof rawLogo === "string" &&
    (rawLogo.startsWith("http://") ||
      rawLogo.startsWith("https://") ||
      rawLogo.startsWith("/"))
      ? rawLogo
      : "";

  let brand_active = true;
  if (raw.brand_active !== undefined) {
    brand_active = Boolean(raw.brand_active);
  } else if (raw.active !== undefined) {
    brand_active = Boolean(raw.active);
  } else if (raw.status !== undefined) {
    brand_active = String(raw.status).toLowerCase() === "active";
  }

  const rawProductCount = raw.productCount ?? raw.product_count;
  const productCount =
    typeof rawProductCount === "number"
      ? rawProductCount
      : !Number.isNaN(Number(rawProductCount)) &&
          rawProductCount !== "" &&
          rawProductCount !== null
        ? Number(rawProductCount)
        : 0;

  const rawPriority = raw.priority ?? raw.sort_order;
  const priority =
    typeof rawPriority === "number"
      ? rawPriority
      : !Number.isNaN(Number(rawPriority)) &&
          rawPriority !== "" &&
          rawPriority !== null
        ? Number(rawPriority)
        : idx;

  return {
    id,
    name,
    slug,
    description,
    logo,
    brand_active,
    productCount,
    priority,
  };
}

export function mapRawBrandList(rawList: unknown[]): ProductBrand[] {
  if (!Array.isArray(rawList)) return [];

  return rawList
    .filter(isRecord)
    .map((item, idx) => mapRawToBrand(item, idx));
}
