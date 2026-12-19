import ApiService from "../ApiService";
import { getApiKeyHeaders } from "../BaseService";
import { slugify } from "@/lib/utils/extract";
import { CreateCategoryPayload, UpdateCategoryPayload } from "./types";

export async function apiGetCategoryAllList(params?: Record<string, unknown>) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/category/all/list",
    method: "get",
    params,
    headers: getApiKeyHeaders(),
  });
}

export async function apiCreateCategory(payload: CreateCategoryPayload) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/category/create",
    method: "post",
    data: payload,
    headers: getApiKeyHeaders(),
  });
}

export async function apiUpdateCategoryStatus(payload: UpdateCategoryPayload) {
  const primaryId = String(payload.id || payload.categoryId || "").trim();
  const fallbackId =
    payload.categoryId !== undefined &&
    payload.categoryId !== null &&
    String(payload.categoryId).trim() !== primaryId
      ? String(payload.categoryId).trim()
      : undefined;

  const activeBool = Boolean(payload.category_active);
  const data: Record<string, unknown> = {
    category_active: activeBool,
    isActive: activeBool,
    active: activeBool,
    is_active: activeBool,
  };

  if (payload.id) {
    data._id = payload.id;
    data.id = payload.id;
  }
  if (payload.categoryId !== undefined && payload.categoryId !== null) {
    data.category_id = payload.categoryId;
  }
  if (payload.category_name !== undefined) {
    data.category_name = payload.category_name;
  }
  if (payload.category_slug !== undefined) {
    data.category_slug = payload.category_slug;
  }
  if (payload.category_description !== undefined) {
    data.category_description = payload.category_description;
  }
  if (payload.category_thumb !== undefined) {
    data.category_thumb = payload.category_thumb;
  }
  if (payload.category_image !== undefined) {
    data.category_image = payload.category_image;
  }
  if (payload.sort_order !== undefined) {
    data.sort_order = payload.sort_order;
  }
  if (payload.parent_id !== undefined) {
    data.parent_id = payload.parent_id;
  }
  if (fallbackId) {
    data.fallback_id = fallbackId;
  }

  const headers = getApiKeyHeaders();
  const encodedId = encodeURIComponent(primaryId);

  try {
    return await ApiService.fetchData<Record<string, unknown>>({
      url: `/category/update/${encodedId}`,
      method: "patch",
      data,
      headers,
    });
  } catch {
    try {
      return await ApiService.fetchData<Record<string, unknown>>({
        url: `/category/update/${encodedId}`,
        method: "post",
        data,
        headers,
      });
    } catch {
      return ApiService.fetchData<Record<string, unknown>>({
        url: "/category/status",
        method: "post",
        data,
        headers,
      });
    }
  }
}

export async function apiDeleteCategory(
  id: string | number,
  fallbackCategoryId?: string | number,
) {
  const primaryId = String(id).trim();
  const fallbackId =
    fallbackCategoryId !== undefined &&
    fallbackCategoryId !== null &&
    String(fallbackCategoryId).trim() !== primaryId
      ? String(fallbackCategoryId).trim()
      : undefined;

  return ApiService.fetchData<Record<string, unknown>>({
    url: `/category/delete/${encodeURIComponent(primaryId)}`,
    method: "delete",
    params: fallbackId ? { fallback_id: fallbackId } : undefined,
    headers: getApiKeyHeaders(),
  });
}

export function buildCreateCategoryPayload(input: {
  name: string;
  slug?: string;
  description?: string;
  image?: string;
  parent_id?: string | number | null;
  category_active?: boolean;
}): CreateCategoryPayload {
  const trimmedName = input.name.trim();
  const resolvedSlug = input.slug?.trim() || slugify(trimmedName);
  const trimmedThumb = input.image?.trim() || "";
  const trimmedDesc = input.description?.trim() || "";

  const rawParent = input.parent_id;
  const cleanParent =
    rawParent !== null &&
    rawParent !== undefined &&
    String(rawParent).trim() !== "" &&
    String(rawParent).trim() !== "null" &&
    String(rawParent).trim() !== "0" &&
    String(rawParent).trim() !== "root"
      ? typeof rawParent === "number"
        ? rawParent
        : String(rawParent).trim()
      : null;

  const payload: CreateCategoryPayload = {
    category_name: trimmedName,
    category_slug: resolvedSlug,
    category_description: trimmedDesc,
    category_thumb: trimmedThumb,
    category_active: input.category_active ?? true,
  };

  if (cleanParent !== null) {
    payload.parent_id = cleanParent;
  }

  return payload;
}
