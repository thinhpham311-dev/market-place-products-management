import {
  Product,
  ProductStatus,
  SpuProductAttributes,
  SpuVariationGroup,
} from "@/types/product";
import {
  extractArrayByKeys,
  extractIdString,
  extractMetadataObject,
  isRecord,
  safeExtractString,
  slugify,
} from "@/lib/utils/extract";
import { DEFAULT_THUMB, SPU_LIST_KEYS, SpuListPaginationMeta } from "./types";

export function extractCreatedSpu(
  data: unknown,
): Record<string, unknown> | null {
  const metadata = extractMetadataObject(data);
  if (!metadata) return null;

  if (isRecord(metadata.spu)) return metadata.spu;
  if (isRecord(metadata.product)) return metadata.product;
  if (
    metadata._id ||
    metadata.product_id ||
    metadata.product_name ||
    metadata.spu_id
  ) {
    return metadata;
  }
  return null;
}

export function extractUpdatedSpu(
  data: unknown,
): Record<string, unknown> | null {
  return extractCreatedSpu(data);
}

function readFiniteNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function extractSpuPaginationMeta(data: unknown): SpuListPaginationMeta {
  const meta: SpuListPaginationMeta = {
    total: null,
    totalPages: null,
    page: null,
    limit: null,
    hasNextPage: null,
    allCount: null,
    publishedCount: null,
    draftedCount: null,
    outOfStockCount: null,
    archivedCount: null,
  };

  const inspect = (obj: unknown, depth = 0) => {
    if (depth > 3 || !isRecord(obj)) return;

    if (meta.total === null) {
      meta.total = readFiniteNumber(
        obj.total ??
          obj.totalCount ??
          obj.total_count ??
          obj.totalItems ??
          obj.total_items ??
          obj.totalDocs ??
          obj.count,
      );
    }
    if (meta.totalPages === null) {
      meta.totalPages = readFiniteNumber(
        obj.totalPages ?? obj.total_pages ?? obj.pages,
      );
    }
    if (meta.page === null) {
      meta.page = readFiniteNumber(
        obj.page ?? obj.currentPage ?? obj.current_page,
      );
    }
    if (meta.limit === null) {
      meta.limit = readFiniteNumber(
        obj.limit ?? obj.pageSize ?? obj.page_size,
      );
    }
    if (meta.hasNextPage === null && typeof obj.hasNextPage === "boolean") {
      meta.hasNextPage = obj.hasNextPage;
    }
    if (meta.allCount === null) {
      meta.allCount = readFiniteNumber(obj.allCount);
    }
    if (meta.publishedCount === null) {
      meta.publishedCount = readFiniteNumber(obj.publishedCount);
    }
    if (meta.draftedCount === null) {
      meta.draftedCount = readFiniteNumber(obj.draftedCount);
    }
    if (meta.outOfStockCount === null) {
      meta.outOfStockCount = readFiniteNumber(obj.outOfStockCount);
    }
    if (meta.archivedCount === null) {
      meta.archivedCount = readFiniteNumber(obj.archivedCount);
    }

    for (const key of [
      "metadata",
      "data",
      "result",
      "pagination",
      "meta",
    ] as const) {
      if (isRecord(obj[key])) {
        inspect(obj[key], depth + 1);
      }
    }
  };

  inspect(data);
  return meta;
}

export function extractSpuArray(
  data: unknown,
): Record<string, unknown>[] | null {
  const direct = extractArrayByKeys(data, SPU_LIST_KEYS);
  if (direct) return direct;

  if (isRecord(data)) {
    const metadata = data.metadata ?? data.data ?? data.result;
    if (isRecord(metadata)) {
      for (const val of Object.values(metadata)) {
        if (Array.isArray(val)) {
          return val.filter(isRecord);
        }
      }
    }
  }

  return null;
}

function extractValidImageUrl(raw: unknown, depth = 0): string | null {
  if (depth > 3 || raw === null || raw === undefined) return null;

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed === "product_thumb" ||
      trimmed === "null" ||
      trimmed === "undefined" ||
      trimmed === "[object Object]" ||
      trimmed.includes("undefined")
    ) {
      return null;
    }
    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("data:image/")
    ) {
      return trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
    }
    if (trimmed.startsWith("res.cloudinary.com/")) {
      return `https://${trimmed}`;
    }
    return null;
  }

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const found = extractValidImageUrl(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  if (isRecord(raw)) {
    const candidates = [
      raw.secure_url,
      raw.secureUrl,
      raw.image_url,
      raw.imageUrl,
      raw.url,
      raw.thumb_url,
      raw.thumbUrl,
      raw.src,
      raw.path,
    ];
    for (const c of candidates) {
      const found = extractValidImageUrl(c, depth + 1);
      if (found) return found;
    }
  }

  return null;
}

function resolveProductImages(
  spu: Record<string, unknown>,
  rawVariations: unknown[],
): { thumb: string; images: string[] } {
  const directThumbCandidates = [
    spu.product_thumb,
    spu.spu_thumb,
    spu.thumb,
    spu.thumbnail,
    spu.product_image,
    spu.image,
  ]
    .map((c) => extractValidImageUrl(c))
    .filter((u): u is string => Boolean(u));

  const rawGalleryArrays = [
    ...(Array.isArray(spu.product_images) ? spu.product_images : []),
    ...(Array.isArray(spu.spu_images) ? spu.spu_images : []),
    ...(Array.isArray(spu.images) ? spu.images : []),
  ]
    .map((c) => extractValidImageUrl(c))
    .filter((u): u is string => Boolean(u));

  const variationImageCandidates: string[] = [];
  for (const grp of rawVariations) {
    if (!isRecord(grp) || !Array.isArray(grp.value)) continue;
    for (const opt of grp.value) {
      if (!isRecord(opt)) continue;
      const imgUrl = extractValidImageUrl(opt.image);
      if (imgUrl && !imgUrl.includes("Image-not-found")) {
        variationImageCandidates.push(imgUrl);
      }
    }
  }

  const allCandidateUrls = Array.from(
    new Set([
      ...directThumbCandidates,
      ...rawGalleryArrays,
      ...variationImageCandidates,
    ]),
  );
  const nonPlaceholderCandidate = allCandidateUrls.find(
    (u) => !u.includes("Image-not-found"),
  );
  const thumb = nonPlaceholderCandidate || allCandidateUrls[0] || DEFAULT_THUMB;

  const gallery = Array.from(new Set([thumb, ...rawGalleryArrays].filter(Boolean)));
  const nonPlaceholder = gallery.filter((u) => !u.includes("Image-not-found"));
  const images =
    nonPlaceholder.length > 0
      ? nonPlaceholder
      : gallery.length > 0
        ? gallery
        : [thumb];

  return { thumb, images };
}

function resolveCategoryFields(spu: Record<string, unknown>): {
  categoryName: string;
  categoryId: string;
  sanitizedProductCategory: string[];
} {
  const rawCategoryCandidate =
    spu.product_category ||
    spu.spu_category ||
    spu.product_type ||
    spu.category ||
    "Chưa phân loại";

  let categoryName = "Chưa phân loại";
  if (Array.isArray(rawCategoryCandidate) && rawCategoryCandidate.length > 0) {
    const first: unknown = rawCategoryCandidate[0];
    categoryName = isRecord(first)
      ? safeExtractString(
          first.name ??
            first.category_name ??
            first.title ??
            first.label ??
            first._id,
          "Chưa phân loại",
        )
      : safeExtractString(first, "Chưa phân loại");
  } else if (isRecord(rawCategoryCandidate)) {
    categoryName = safeExtractString(
      rawCategoryCandidate.name ??
        rawCategoryCandidate.category_name ??
        rawCategoryCandidate.title ??
        rawCategoryCandidate.label ??
        rawCategoryCandidate._id,
      "Chưa phân loại",
    );
  } else {
    categoryName = safeExtractString(rawCategoryCandidate, "Chưa phân loại");
  }
  if (!categoryName || categoryName === "[object Object]") {
    categoryName = "Chưa phân loại";
  }

  const rawCategoryId = spu.categoryId ?? spu.category_id;
  const categoryId = String(
    extractIdString(rawCategoryId) ||
      extractIdString(rawCategoryCandidate) ||
      categoryName,
  );

  const rawCatArray: unknown[] = Array.isArray(spu.product_category)
    ? spu.product_category
    : Array.isArray(rawCategoryCandidate)
      ? rawCategoryCandidate
      : [categoryName];
  const sanitizedProductCategory: string[] = rawCatArray
    .map((item) => {
      if (item === null || item === undefined) return "";
      if (isRecord(item)) {
        return (
          extractIdString(item) ||
          safeExtractString(item.name ?? item.category_name ?? item.title, "")
        );
      }
      const str = String(item).trim();
      return str === "[object Object]" ? "" : str;
    })
    .filter((s): s is string => Boolean(s && s !== "[object Object]"));

  return { categoryName, categoryId, sanitizedProductCategory };
}

export function mapSpuToProduct(
  spu: Record<string, unknown>,
  idx = 0,
  defaultStatus: ProductStatus = "draft",
): Product {
  const rawProductId =
    spu.product_id !== undefined &&
    spu.product_id !== null &&
    String(spu.product_id).trim() !== ""
      ? String(spu.product_id).trim()
      : spu.spu_id !== undefined &&
          spu.spu_id !== null &&
          String(spu.spu_id).trim() !== ""
        ? String(spu.spu_id).trim()
        : undefined;
  const rawMongoId =
    spu._id !== undefined && spu._id !== null && String(spu._id).trim() !== ""
      ? String(spu._id).trim()
      : undefined;

  const id = String(
    rawProductId || rawMongoId || spu.id || `spu-${Date.now()}-${idx}`,
  );
  const resolvedStatus: ProductStatus =
    spu.isDeleted === true
      ? "archived"
      : spu.isPublished === true
        ? "active"
        : spu.isDraft === true || spu.isPublished === false
          ? "draft"
          : defaultStatus;

  const name = String(
    spu.product_name ||
      spu.spu_name ||
      spu.name ||
      spu.title ||
      (resolvedStatus === "active" ? "Sản phẩm đang bán" : "Sản phẩm nháp"),
  );
  const slug = String(
    spu.product_slug || spu.spu_slug || spu.slug || slugify(name) || id,
  );
  const price = Number(spu.product_price ?? spu.spu_price ?? spu.price ?? 0);
  const stock = Number(
    spu.product_quantity ?? spu.spu_quantity ?? spu.quantity ?? spu.stock ?? 0,
  );

  const rawVariations = Array.isArray(spu.product_variations)
    ? spu.product_variations
    : Array.isArray(spu.spu_variations)
      ? spu.spu_variations
      : [];

  const { thumb, images } = resolveProductImages(spu, rawVariations);
  const { categoryName, categoryId, sanitizedProductCategory } =
    resolveCategoryFields(spu);

  const rawAttributes = (
    isRecord(spu.product_attributes)
      ? spu.product_attributes
      : isRecord(spu.spu_attributes)
        ? spu.spu_attributes
        : {}
  ) as SpuProductAttributes;

  const rawBrand: unknown =
    spu.product_brand ||
    rawAttributes?.brand ||
    rawAttributes?.manufacturer ||
    spu.brand ||
    "NovaShop";
  const brandName = isRecord(rawBrand)
    ? safeExtractString(
        rawBrand.name ?? rawBrand.brand_name ?? rawBrand.title ?? rawBrand._id,
        "NovaShop",
      )
    : safeExtractString(rawBrand, "NovaShop");

  const createdAt = spu.createdAt
    ? String(spu.createdAt).split("T")[0]
    : new Date().toISOString().split("T")[0];
  const updatedAt = spu.updatedAt
    ? String(spu.updatedAt).split("T")[0]
    : createdAt;

  return {
    id,
    product_id: rawProductId || rawMongoId || id,
    spu_id: rawMongoId || rawProductId || id,
    sku: String(
      rawProductId || spu.sku || `SPU-${id.slice(-6).toUpperCase()}`,
    ),
    name: safeExtractString(name, `Sản phẩm #${idx + 1}`),
    slug: safeExtractString(slug, id),
    description: safeExtractString(
      spu.product_description || spu.spu_description || spu.description || "",
      "",
    ),
    shortDescription: safeExtractString(
      spu.product_description ||
        spu.spu_description ||
        spu.shortDescription ||
        "",
      "",
    ),
    category: categoryName,
    categoryId,
    brand: brandName,
    product_brand: brandName,
    product_category: sanitizedProductCategory,
    tags: Array.isArray(spu.tags)
      ? (spu.tags as string[])
      : resolvedStatus === "active"
        ? ["published", "spu"]
        : ["draft", "spu"],
    price,
    originalPrice: Number(spu.originalPrice ?? price),
    costPrice: Number(spu.costPrice ?? Math.round(price * 0.7)),
    stock,
    lowStockThreshold: Number(spu.lowStockThreshold ?? 10),
    thumbnail: thumb,
    images,
    status: resolvedStatus,
    soldCount: Number(spu.product_sold ?? spu.soldCount ?? 0),
    rating: Number(
      spu.product_ratingsAverage ??
        spu.spu_ratingsAverage ??
        spu.rating ??
        4.5,
    ),
    reviewCount: Number(spu.reviewCount ?? 0),
    revenue: Number(
      spu.revenue ?? Number(spu.product_sold ?? spu.soldCount ?? 0) * price,
    ),
    hasVariants: rawVariations.length > 0,
    variantAttributes: rawVariations.map((v) => {
      const grp = isRecord(v) ? v : {};
      const opts = Array.isArray(grp.value)
        ? grp.value.map((opt) =>
            isRecord(opt)
              ? String(opt.label || opt.value || "")
              : String(opt),
          )
        : Array.isArray(grp.options)
          ? grp.options.map(String)
          : Array.isArray(grp.values)
            ? grp.values.map(String)
            : [];
      return {
        name: String(grp.label || grp.name || "Phân loại"),
        values: opts,
      };
    }),
    channels: Array.isArray(spu.channels)
      ? (spu.channels as Product["channels"])
      : ["website"],
    product_attributes: rawAttributes,
    product_variations:
      rawVariations.length > 0
        ? (rawVariations as SpuVariationGroup[])
        : undefined,
    createdAt,
    updatedAt,
  };
}
