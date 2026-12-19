import { ProductCategory } from "@/types/product";
import {
  extractIdString,
  extractMetadataObject,
  isRecord,
  safeExtractString,
  slugify,
} from "@/lib/utils/extract";
import { CATEGORY_ARRAY_KEYS, CATEGORY_CHILD_KEYS } from "./types";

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

function parseOptionalNumeric(val: unknown): number | undefined {
  if (typeof val === "number" && !Number.isNaN(val)) return val;
  if (typeof val === "string" && val.trim() !== "" && !Number.isNaN(Number(val))) {
    return Number(val);
  }
  return undefined;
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

  const left = parseOptionalNumeric(raw.category_left ?? raw.left ?? raw.lft);
  const right = parseOptionalNumeric(raw.category_right ?? raw.right ?? raw.rgt);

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
