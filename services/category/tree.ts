import { ProductCategory } from "@/types/product";
import { extractIdString, safeExtractString } from "@/lib/utils/extract";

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
