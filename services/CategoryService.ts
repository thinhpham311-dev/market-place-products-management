import ApiService from "./ApiService";
import { getApiKeyHeaders } from "./BaseService";
import { ProductCategory } from "@/types/product";
import {
  extractIdString,
  extractMetadataObject,
  isRecord,
  safeExtractString,
  slugify,
} from "@/lib/utils/extract";

export { extractIdString, safeExtractString };

export const NEXT_CATEGORY_ALL_LIST_ENDPOINT = "/api/category/all/list";
export const NEXT_CATEGORY_CREATE_ENDPOINT = "/api/category/create";
export const NEXT_CATEGORY_UPDATE_ENDPOINT = "/api/category/update";
export const NEXT_CATEGORY_DELETE_ENDPOINT = "/api/category/delete";

export interface CreateCategoryPayload {
  category_name: string;
  category_description?: string;
  category_slug?: string;
  category_active?: boolean;
  category_thumb?: string;
  parent_id?: string | number | null;
  sort_order?: number;
}

export interface UpdateCategoryPayload {
  id: string;
  categoryId?: string | number;
  category_active: boolean;
  category_name?: string;
  category_slug?: string;
  category_description?: string;
  category_thumb?: string;
  category_image?: string;
  parent_id?: string | number | null;
  sort_order?: number;
}

const CATEGORY_ARRAY_KEYS = [
  "categories",
  "category",
  "tree",
  "children",
  "items",
  "list",
  "results",
  "docs",
  "rows",
  "data",
] as const;

const CATEGORY_CHILD_KEYS = [
  "children",
  "category_children",
  "category_child",
  "category_childs",
  "childs",
  "categories",
  "subCategories",
  "sub_categories",
  "subcategories",
  "child",
  "items",
  "nodes",
] as const;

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

export function extractCreatedCategory(
  data: unknown,
): Record<string, unknown> | null {
  const metadata = extractMetadataObject(data);
  if (!metadata) return null;
  if (isRecord(metadata.category)) {
    return metadata.category;
  }
  return metadata;
}

function isCategoryLikeObject(val: unknown): val is Record<string, unknown> {
  if (!isRecord(val)) return false;
  return Boolean(
    val.category_name ||
      val.name ||
      val.cat_name ||
      val.category_slug ||
      val.slug ||
      val.category_id !== undefined ||
      val._id !== undefined ||
      val.id !== undefined,
  );
}

export function extractCategoryArray(
  data: unknown,
): Record<string, unknown>[] | null {
  if (!data) return null;
  if (Array.isArray(data)) return data.filter(isRecord);
  if (!isRecord(data)) return null;

  const findArrayInContainer = (
    container: unknown,
    depth = 0,
  ): Record<string, unknown>[] | null => {
    if (!container || depth > 3) return null;
    if (Array.isArray(container)) return container.filter(isRecord);
    if (!isRecord(container)) return null;

    let fallbackEmptyArray: Record<string, unknown>[] | null = null;

    for (const key of CATEGORY_ARRAY_KEYS) {
      const val = container[key];
      if (Array.isArray(val)) {
        if (val.length > 0) return val.filter(isRecord);
        if (!fallbackEmptyArray) fallbackEmptyArray = [];
      }
    }

    for (const [key, val] of Object.entries(container)) {
      if (key === "ancestors" || key === "category_ancestors") continue;
      if (Array.isArray(val)) {
        if (val.length > 0 && val.some(isCategoryLikeObject)) {
          return val.filter(isRecord);
        }
        if (!fallbackEmptyArray) {
          fallbackEmptyArray = val.filter(isRecord);
        }
      }
    }

    for (const key of CATEGORY_ARRAY_KEYS) {
      const val = container[key];
      if (isRecord(val)) {
        const nested = findArrayInContainer(val, depth + 1);
        if (nested && nested.length > 0) return nested;
        if (nested && !fallbackEmptyArray) fallbackEmptyArray = nested;
      }
    }

    if (isCategoryLikeObject(container)) {
      return [container];
    }

    return fallbackEmptyArray;
  };

  const metadata = data.metadata ?? data.data ?? data.result;
  if (metadata !== undefined) {
    const fromMetadata = findArrayInContainer(metadata, 0);
    if (fromMetadata) return fromMetadata;
  }

  return findArrayInContainer(data, 0);
}

function normalizeForCategoryMatch(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function extractParentIdentifier(rawParent: unknown): string | null {
  const str = extractIdString(rawParent);
  if (
    !str ||
    str === "0" ||
    str === "null" ||
    str === "undefined" ||
    str === "root" ||
    str === "000000000000000000000000"
  ) {
    return null;
  }
  return str;
}

function extractRawChildArray(
  raw: Record<string, unknown>,
): Record<string, unknown>[] | null {
  for (const key of CATEGORY_CHILD_KEYS) {
    const candidate = raw[key];
    if (Array.isArray(candidate) && candidate.length > 0) {
      const valid = candidate.filter(isCategoryLikeObject);
      if (valid.length > 0) return valid;
    }
  }

  for (const [key, val] of Object.entries(raw)) {
    if (
      key === "ancestors" ||
      key === "category_ancestors" ||
      (CATEGORY_CHILD_KEYS as readonly string[]).includes(key)
    ) {
      continue;
    }
    if (Array.isArray(val) && val.length > 0) {
      const valid = val.filter(isCategoryLikeObject);
      if (valid.length > 0) return valid;
    }
  }

  return null;
}

export function mapRawToCategory(
  raw: Record<string, unknown>,
  idx = 0,
  fallbackParentId: string | null = null,
  pathPrefix = "",
): ProductCategory {
  const pathKey = pathPrefix ? `${pathPrefix}-${idx}` : String(idx);
  const rawNameCandidate =
    raw.category_name ?? raw.cat_name ?? raw.name ?? raw.label ?? raw.title;
  const name =
    safeExtractString(rawNameCandidate, "") || `Danh mục #${idx + 1}`;

  const rawSlugCandidate = raw.category_slug ?? raw.cat_slug ?? raw.slug;
  const extractedSlug = safeExtractString(rawSlugCandidate, "");
  const slug =
    (extractedSlug && extractedSlug !== "object-object" ? extractedSlug : "") ||
    slugify(name) ||
    `danh-muc-${pathKey}`;

  const rawId =
    extractIdString(raw._id) ??
    extractIdString(raw.category_id) ??
    extractIdString(raw.cat_id) ??
    extractIdString(raw.id) ??
    extractIdString(raw.value) ??
    (slug ? `${slug}-${pathKey}` : null);

  const id =
    rawId && rawId !== "[object Object]" ? rawId : `cat-${pathKey}`;

  const rawCatId = raw.category_id ?? raw.cat_id;
  const categoryId =
    typeof rawCatId === "number"
      ? rawCatId
      : typeof rawCatId === "string" &&
          rawCatId.trim() !== "" &&
          rawCatId.trim() !== "[object Object]"
        ? !Number.isNaN(Number(rawCatId))
          ? Number(rawCatId)
          : rawCatId.trim()
        : undefined;

  const rawDescCandidate =
    raw.category_description ?? raw.cat_description ?? raw.description;
  const description = safeExtractString(rawDescCandidate, "");
  const rawImage =
    raw.category_thumb ||
    raw.category_image ||
    raw.Category_thumb ||
    raw.cat_thumb ||
    raw.image ||
    raw.thumb ||
    raw.icon;
  const image =
    typeof rawImage === "string" &&
    (rawImage.startsWith("http://") ||
      rawImage.startsWith("https://") ||
      rawImage.startsWith("/"))
      ? rawImage
      : undefined;

  const parentCandidates = [
    raw.parent_id,
    raw.category_parentId,
    raw.parentId,
    raw.category_parent_id,
    raw.cat_parent_id,
    raw.parent,
    fallbackParentId,
  ];

  let normalizedParentId: string | null = null;
  for (const cand of parentCandidates) {
    const extracted = extractParentIdentifier(cand);
    if (extracted) {
      normalizedParentId = extracted;
      break;
    }
  }

  const rawActive =
    raw.category_active ??
    raw.is_active ??
    raw.isActive ??
    raw.active ??
    (raw.isDraft === true
      ? false
      : raw.isPublished === true
        ? true
        : undefined);

  const categoryActive =
    typeof rawActive === "boolean"
      ? rawActive
      : typeof rawActive === "string"
        ? rawActive.toLowerCase() !== "false" && rawActive !== "0"
        : typeof rawActive === "number"
          ? rawActive !== 0
          : true;

  const rawLeft = raw.category_left ?? raw.left ?? raw.lft;
  const rawRight = raw.category_right ?? raw.right ?? raw.rgt;
  const left =
    typeof rawLeft === "number" && !Number.isNaN(rawLeft)
      ? rawLeft
      : typeof rawLeft === "string" &&
          rawLeft.trim() !== "" &&
          !Number.isNaN(Number(rawLeft))
        ? Number(rawLeft)
        : undefined;
  const right =
    typeof rawRight === "number" && !Number.isNaN(rawRight)
      ? rawRight
      : typeof rawRight === "string" &&
          rawRight.trim() !== "" &&
          !Number.isNaN(Number(rawRight))
        ? Number(rawRight)
        : undefined;

  const rawChildren = extractRawChildArray(raw);
  const children = rawChildren
    ? rawChildren.map((child, childIdx) =>
        mapRawToCategory(child, childIdx, id, pathKey),
      )
    : undefined;

  return {
    id,
    ...(categoryId !== undefined ? { categoryId } : {}),
    name,
    slug,
    description: description || undefined,
    icon: typeof raw.icon === "string" ? raw.icon : "Layers",
    image,
    productCount: Number(
      raw.productCount ?? raw.category_product_count ?? raw.count ?? 0,
    ),
    parentId: normalizedParentId,
    category_active: categoryActive,
    ...(left !== undefined ? { left } : {}),
    ...(right !== undefined ? { right } : {}),
    ...(children && children.length > 0 ? { children } : {}),
  };
}

export function mapRawCategoryList(
  rawList: Record<string, unknown>[],
): ProductCategory[] {
  const mappedRoots = rawList.map((item, idx) =>
    mapRawToCategory(item, idx, null, String(idx)),
  );
  const byId = new Map<string, ProductCategory>();

  const collectAll = (
    items: ProductCategory[],
    parentId: string | null = null,
  ) => {
    for (const item of items) {
      const existing = byId.get(item.id);
      const effectiveParentId =
        item.parentId && item.parentId !== item.id
          ? item.parentId
          : parentId && parentId !== item.id
            ? parentId
            : existing?.parentId && existing.parentId !== item.id
              ? existing.parentId
              : null;
      byId.set(item.id, {
        ...(existing || {}),
        ...item,
        parentId: effectiveParentId,
      });

      if (item.children && item.children.length > 0) {
        collectAll(item.children, item.id);
      }
    }
  };

  collectAll(mappedRoots, null);
  return Array.from(byId.values());
}

export function buildCategoryTree(
  categories: ProductCategory[],
): ProductCategory[] {
  const nodeMap = new Map<string, ProductCategory>();
  const aliasMap = new Map<string, string>();

  const registerAlias = (rawKey: string, targetId: string) => {
    const trimmed = rawKey.trim();
    if (!trimmed) return;
    aliasMap.set(trimmed, targetId);
    aliasMap.set(trimmed.toLowerCase(), targetId);
    const normalized = normalizeForCategoryMatch(trimmed);
    if (normalized) aliasMap.set(normalized, targetId);
  };

  const registerNode = (
    cat: ProductCategory,
    fallbackParentId: string | null = null,
  ) => {
    const existing = nodeMap.get(cat.id);
    const candidateParent =
      cat.parentId ?? existing?.parentId ?? fallbackParentId ?? null;
    const parentId =
      candidateParent && candidateParent !== cat.id ? candidateParent : null;

    nodeMap.set(cat.id, {
      ...(existing || {}),
      ...cat,
      parentId,
      children: [],
    });

    registerAlias(String(cat.id), cat.id);
    if (cat.categoryId !== undefined && cat.categoryId !== null) {
      registerAlias(String(cat.categoryId), cat.id);
    }
    if (cat.slug) registerAlias(cat.slug, cat.id);
    if (cat.name) registerAlias(cat.name, cat.id);

    if (cat.children && cat.children.length > 0) {
      for (const child of cat.children) {
        registerNode(child, cat.id);
      }
    }
  };

  for (const cat of categories) {
    registerNode(cat, null);
  }

  const parentOf = new Map<string, string>();
  const wouldCreateCycle = (
    childId: string,
    targetParentId: string,
  ): boolean => {
    let cursor: string | undefined = targetParentId;
    const visited = new Set<string>();
    while (cursor) {
      if (cursor === childId || visited.has(cursor)) return true;
      visited.add(cursor);
      cursor = parentOf.get(cursor);
    }
    return false;
  };

  const attachChild = (
    parentId: string,
    childNode: ProductCategory,
  ): boolean => {
    if (parentId === childNode.id) return false;
    const parentNode = nodeMap.get(parentId);
    if (!parentNode || wouldCreateCycle(childNode.id, parentId)) return false;

    if (!parentNode.children) {
      parentNode.children = [];
    }
    if (!parentNode.children.some((c) => c.id === childNode.id)) {
      parentNode.children.push(childNode);
    }
    parentOf.set(childNode.id, parentId);
    return true;
  };

  for (const node of nodeMap.values()) {
    if (!node.parentId) continue;
    const rawParentKey = String(node.parentId).trim();
    if (!rawParentKey || rawParentKey === node.id) continue;

    let resolvedParentId: string | undefined =
      aliasMap.get(rawParentKey) ??
      aliasMap.get(rawParentKey.toLowerCase()) ??
      aliasMap.get(normalizeForCategoryMatch(rawParentKey));

    if (!resolvedParentId) {
      const lowerKey = rawParentKey.toLowerCase();
      const normKey = normalizeForCategoryMatch(rawParentKey);
      for (const candidate of nodeMap.values()) {
        if (candidate.id === node.id) continue;
        if (
          String(candidate.id).toLowerCase() === lowerKey ||
          (candidate.categoryId !== undefined &&
            String(candidate.categoryId).toLowerCase() === lowerKey) ||
          (candidate.slug && candidate.slug.toLowerCase() === lowerKey) ||
          (candidate.name && candidate.name.toLowerCase().trim() === lowerKey) ||
          (normKey &&
            candidate.name &&
            normalizeForCategoryMatch(candidate.name) === normKey) ||
          (normKey &&
            candidate.slug &&
            normalizeForCategoryMatch(candidate.slug) === normKey)
        ) {
          resolvedParentId = candidate.id;
          break;
        }
      }
    }

    if (resolvedParentId && resolvedParentId !== node.id) {
      attachChild(resolvedParentId, node);
    }
  }

  const allNodes = Array.from(nodeMap.values());
  const nodesWithLeftRight = allNodes.filter(
    (n) =>
      typeof n.left === "number" &&
      typeof n.right === "number" &&
      n.right > n.left,
  );

  if (nodesWithLeftRight.length > 1) {
    for (const node of nodesWithLeftRight) {
      if (parentOf.has(node.id)) continue;

      let bestParent: ProductCategory | null = null;
      let bestSpan = Infinity;

      for (const candidate of nodesWithLeftRight) {
        if (candidate.id === node.id) continue;
        if (
          candidate.left! < node.left! &&
          candidate.right! > node.right!
        ) {
          const span = candidate.right! - candidate.left!;
          if (span < bestSpan) {
            bestSpan = span;
            bestParent = candidate;
          }
        }
      }

      if (bestParent) {
        attachChild(bestParent.id, node);
      }
    }
  }

  const roots = Array.from(nodeMap.values()).filter(
    (node) => !parentOf.has(node.id),
  );

  if (roots.length === 0 && nodeMap.size > 0) {
    return Array.from(nodeMap.values());
  }

  return roots;
}

export function matchesProductCategoryKeys(
  product: { categoryId?: string; category?: string; product_category?: unknown[] },
  keys: Set<string>,
): boolean {
  if (product.categoryId && keys.has(String(product.categoryId))) return true;
  if (product.category) {
    const catStr = String(product.category).trim();
    if (keys.has(catStr) || keys.has(catStr.toLowerCase())) return true;
  }
  if (Array.isArray(product.product_category)) {
    return product.product_category.some((cid) => {
      const objId = extractIdString(cid);
      if (objId && (keys.has(objId) || keys.has(objId.toLowerCase()))) return true;
      const objName = safeExtractString(cid, "").trim();
      return Boolean(
        objName &&
          objName !== "[object Object]" &&
          (keys.has(objName) || keys.has(objName.toLowerCase())),
      );
    });
  }
  return false;
}

export function flattenCategoryTreeWithDepth(
  categories: ProductCategory[],
): Array<{ category: ProductCategory; depth: number }> {
  const tree = buildCategoryTree(categories);
  const result: Array<{ category: ProductCategory; depth: number }> = [];

  const traverse = (nodes: ProductCategory[], depth: number) => {
    for (const node of nodes) {
      result.push({ category: node, depth });
      if (node.children && node.children.length > 0) {
        traverse(node.children, depth + 1);
      }
    }
  };

  traverse(tree, 0);
  return result;
}
