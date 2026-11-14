import ApiService from "./ApiService";
import { ProductBrand } from "@/types/product";
import {
  NEXT_PUBLIC_API_KEY,
  REQUEST_HEADER_API_KEY,
} from "@/constants/api/api.constant";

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

/**
 * Calls API /v1/api/brand/all/list (via Next.js proxy /api/brand/all/list)
 */
export async function apiGetBrandAllList(params?: Record<string, unknown>) {
  return ApiService.fetchData<Record<string, any>>({
    url: "/brand/all/list",
    method: "get",
    params,
    headers: {
      [REQUEST_HEADER_API_KEY]:
        process.env.NEXT_PUBLIC_API_KEY || NEXT_PUBLIC_API_KEY,
    },
  });
}

function safeExtractString(val: unknown, fallback = ""): string {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "[object Object]") return fallback;
    return trimmed;
  }
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val);
  }
  if (typeof val === "object") {
    const obj = val as Record<string, any>;
    const candidate =
      obj.name ??
      obj.brand_name ??
      obj.title ??
      obj.label ??
      obj.description ??
      obj.brand_description;
    if (candidate !== undefined && candidate !== null && candidate !== val) {
      const extracted = safeExtractString(candidate, "");
      if (extracted) return extracted;
    }
    const idCandidate = obj._id ?? obj.brand_id ?? obj.id;
    if (idCandidate !== undefined && idCandidate !== null && idCandidate !== val) {
      const extracted = safeExtractString(idCandidate, "");
      if (extracted) return extracted;
    }
    return fallback;
  }
  return fallback;
}

function extractIdString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (
      !trimmed ||
      trimmed === "null" ||
      trimmed === "undefined" ||
      trimmed === "[object Object]"
    ) {
      return null;
    }
    return trimmed;
  }
  if (typeof val === "number") return String(val);
  if (typeof val === "object") {
    const obj = val as Record<string, any>;
    const nested =
      obj.$oid ??
      obj._id ??
      obj.brand_id ??
      obj.id ??
      obj.value ??
      obj.brand_slug ??
      obj.slug;
    if (nested !== undefined && nested !== null && nested !== val) {
      return extractIdString(nested);
    }
  }
  return null;
}

/**
 * Extracts raw brand array from multiple standard backend response shapes.
 */
export function extractBrandArray(data: any): any[] | null {
  if (!data) return null;
  if (Array.isArray(data)) return data;

  const metadata = data.metadata ?? data.data ?? data.result;
  if (Array.isArray(metadata)) return metadata;

  if (metadata && typeof metadata === "object") {
    const explicitKeys = [
      "brands",
      "brand",
      "brandList",
      "brand_list",
      "list",
      "items",
      "docs",
      "results",
      "data",
    ];
    for (const key of explicitKeys) {
      if (Array.isArray(metadata[key])) return metadata[key];
    }
  }

  if (typeof data === "object") {
    const explicitKeys = [
      "brands",
      "brand",
      "brandList",
      "brand_list",
      "list",
      "items",
      "docs",
      "results",
      "data",
    ];
    for (const key of explicitKeys) {
      if (Array.isArray(data[key])) return data[key];
    }
  }

  return null;
}

/**
 * Maps a single raw object from API /v1/api/brand/all/list into typed ProductBrand.
 */
export function mapRawToBrand(raw: Record<string, any>, idx = 0): ProductBrand {
  const rawName =
    raw.brand_name ??
    raw.name ??
    raw.title ??
    raw.label;
  const name = safeExtractString(rawName, "") || `Thương hiệu #${idx + 1}`;

  const rawSlug = raw.brand_slug ?? raw.slug;
  const extractedSlug = safeExtractString(rawSlug, "");
  const slug =
    (extractedSlug && extractedSlug !== "object-object" ? extractedSlug : "") ||
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") ||
    `brand-${idx + 1}`;

  const rawId =
    extractIdString(raw._id) ??
    extractIdString(raw.brand_id) ??
    extractIdString(raw.id) ??
    extractIdString(raw.value) ??
    (slug ? `brand-${slug}` : null);

  const id = rawId || `brand-${idx + 1}`;

  const rawDesc = raw.brand_description ?? raw.description;
  const description = safeExtractString(rawDesc, "");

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
      : !Number.isNaN(Number(rawProductCount)) && rawProductCount !== "" && rawProductCount !== null
      ? Number(rawProductCount)
      : 0;

  const rawPriority = raw.priority ?? raw.sort_order;
  const priority =
    typeof rawPriority === "number"
      ? rawPriority
      : !Number.isNaN(Number(rawPriority)) && rawPriority !== "" && rawPriority !== null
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

/**
 * Transforms an array of raw brand items into typed ProductBrand[].
 */
export function mapRawBrandList(rawList: any[]): ProductBrand[] {
  if (!Array.isArray(rawList)) return [];

  return rawList
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => mapRawToBrand(item, idx));
}
