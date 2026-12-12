/**
 * Shared extraction, normalization, and slug helpers for API payloads and domain objects.
 */

export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function extractIdString(val: unknown): string | null {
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
  if (isRecord(val)) {
    const nested =
      val.$oid ??
      val._id ??
      val.id ??
      val.value ??
      val.category_id ??
      val.cat_id ??
      val.brand_id ??
      val.product_id ??
      val.spu_id ??
      val.slug ??
      val.category_slug ??
      val.brand_slug;
    if (nested !== undefined && nested !== null && nested !== val) {
      return extractIdString(nested);
    }
  }
  return null;
}

export function safeExtractString(val: unknown, fallback = ""): string {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "[object Object]") return fallback;
    return trimmed;
  }
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val);
  }
  if (isRecord(val)) {
    const candidate =
      val.name ??
      val.category_name ??
      val.brand_name ??
      val.product_name ??
      val.cat_name ??
      val.title ??
      val.label ??
      val.vi ??
      val.en ??
      val.description ??
      val.category_description ??
      val.brand_description;

    if (candidate !== undefined && candidate !== null && candidate !== val) {
      const extracted = safeExtractString(candidate, "");
      if (extracted) return extracted;
    }

    const idCandidate =
      val._id ?? val.category_id ?? val.brand_id ?? val.id ?? val.cat_id;
    if (idCandidate !== undefined && idCandidate !== null && idCandidate !== val) {
      const extracted = safeExtractString(idCandidate, "");
      if (extracted) return extracted;
    }
    return fallback;
  }
  return fallback;
}

export function extractMetadataObject(data: unknown): Record<string, unknown> | null {
  if (!isRecord(data)) return null;
  const meta = data.metadata ?? data.data ?? data.result ?? data;
  return isRecord(meta) ? meta : null;
}

export function extractArrayByKeys(
  data: unknown,
  candidateKeys: readonly string[],
): Record<string, unknown>[] | null {
  if (!data) return null;
  if (Array.isArray(data)) {
    return data.filter(isRecord);
  }
  if (!isRecord(data)) return null;

  const metadata = data.metadata ?? data.data ?? data.result;
  if (Array.isArray(metadata)) {
    return metadata.filter(isRecord);
  }

  if (isRecord(metadata)) {
    for (const key of candidateKeys) {
      const nested = metadata[key];
      if (Array.isArray(nested)) {
        return nested.filter(isRecord);
      }
    }
  }

  for (const key of candidateKeys) {
    const direct = data[key];
    if (Array.isArray(direct)) {
      return direct.filter(isRecord);
    }
  }

  return null;
}

export function getHttpErrorStatus(error: unknown): number | undefined {
  if (!isRecord(error)) return undefined;
  const response = error.response;
  if (!isRecord(response)) return undefined;
  return typeof response.status === "number" ? response.status : undefined;
}
