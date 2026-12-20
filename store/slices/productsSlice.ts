import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Product, ProductStatus, InventoryLog } from '@/types/product';
import { safeExtractString } from '@/lib/utils/extract';

interface ProductsState {
  items: Product[];
  inventoryLogs: InventoryLog[];
  publishedOverrides?: Record<string, boolean>;
}

const initialState: ProductsState = {
  items: [],
  inventoryLogs: [],
  publishedOverrides: {},
};

function matchesProductId(product: Product, targetId: string): boolean {
  return (
    product.id === targetId ||
    product.product_id === targetId ||
    product.spu_id === targetId ||
    product.sku === targetId
  );
}

function recordPublishedOverride(
  state: ProductsState,
  product: Product,
  isPublished: boolean
) {
  if (!state.publishedOverrides) {
    state.publishedOverrides = {};
  }
  state.publishedOverrides[product.id] = isPublished;
  if (product.product_id) {
    state.publishedOverrides[product.product_id] = isPublished;
  }
  if (product.spu_id) {
    state.publishedOverrides[product.spu_id] = isPublished;
  }
}

function isProductExplicitlyUnpublished(
  product: Product,
  overrides?: Record<string, boolean>
): boolean {
  if (!overrides) return false;
  return (
    overrides[product.id] === false ||
    (Boolean(product.product_id) && overrides[product.product_id!] === false) ||
    (Boolean(product.spu_id) && overrides[product.spu_id!] === false)
  );
}

function isProductPublishedByOverride(
  product: Product,
  overrides?: Record<string, boolean>
): boolean {
  if (!overrides) return false;
  if (isProductExplicitlyUnpublished(product, overrides)) return false;
  return Boolean(
    overrides[product.id] ||
      (product.product_id && overrides[product.product_id]) ||
      (product.spu_id && overrides[product.spu_id])
  );
}


function isFallbackPlaceholderImage(url?: string): boolean {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  return (
    trimmed === 'product_thumb' ||
    trimmed.includes('Image-not-found') ||
    trimmed.includes('images.unsplash.com/photo-1523275335684')
  );
}

function mergePreservedMedia(incoming: Product, existingItems: Product[]): Product {
  const matched = existingItems.find(
    (item) =>
      item.id === incoming.id ||
      (Boolean(incoming.product_id) && matchesProductId(item, incoming.product_id!)) ||
      (Boolean(incoming.spu_id) && matchesProductId(item, incoming.spu_id!))
  );
  if (!matched) return incoming;

  const incomingThumbIsFallback = isFallbackPlaceholderImage(incoming.thumbnail);
  const existingThumbIsReal = !isFallbackPlaceholderImage(matched.thumbnail);
  const nextThumb =
    incomingThumbIsFallback && existingThumbIsReal
      ? matched.thumbnail
      : incoming.thumbnail;

  const incomingRealImages = (incoming.images || []).filter(
    (u) => !isFallbackPlaceholderImage(u)
  );
  const existingRealImages = (matched.images || []).filter(
    (u) => !isFallbackPlaceholderImage(u)
  );
  const nextImages =
    incomingRealImages.length >= existingRealImages.length && incomingRealImages.length > 0
      ? incoming.images
      : existingRealImages.length > 0
        ? Array.from(new Set([nextThumb, ...existingRealImages].filter(Boolean)))
        : incoming.images;

  return {
    ...incoming,
    thumbnail: nextThumb,
    images: nextImages,
    warehouseStock: incoming.warehouseStock ?? matched.warehouseStock,
  };
}

function sanitizeProduct(p: Product): Product {
  const safeName = safeExtractString(p.name, 'Sản phẩm');
  const safeCategory = safeExtractString(p.category, 'Chưa phân loại');
  const safeCategoryId = safeExtractString(p.categoryId, 'cat-1');
  const safeBrand = safeExtractString(p.brand, 'NovaShop');
  const safeProductCategory = Array.isArray(p.product_category)
    ? p.product_category
        .map((c) => safeExtractString(c, ''))
        .filter((c) => Boolean(c && c !== '[object Object]'))
    : safeCategoryId ? [safeCategoryId] : [];

  return {
    ...p,
    name: safeName,
    category: safeCategory,
    categoryId: safeCategoryId,
    brand: safeBrand,
    product_brand: safeExtractString(p.product_brand, safeBrand),
    product_category: safeProductCategory,
    slug: p.slug === 'object-object' || !p.slug ? p.id : p.slug,
  };
}

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    // Create
    addProduct(state, action: PayloadAction<Product>) {
      state.items.unshift(sanitizeProduct(action.payload));
    },

    // Update
    updateProduct(state, action: PayloadAction<{ id: string; changes: Partial<Product> }>) {
      const index = state.items.findIndex((p) => p.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = sanitizeProduct({ ...state.items[index], ...action.payload.changes });
      }
    },

    // Delete
    deleteProduct(state, action: PayloadAction<string>) {
      state.items = state.items.filter((p) => p.id !== action.payload);
    },

    // Duplicate
    duplicateProduct(state, action: PayloadAction<Product>) {
      const duplicated: Product = {
        ...action.payload,
        id: `prod-${Date.now()}`,
        sku: `${action.payload.sku}-COPY`,
        name: `${action.payload.name} (Bản sao)`,
        soldCount: 0,
        revenue: 0,
        reviewCount: 0,
        status: 'draft',
        createdAt: new Date().toISOString().split('T')[0],
        updatedAt: new Date().toISOString().split('T')[0],
      };
      state.items.unshift(duplicated);
    },

    // Toggle status
    toggleStatus(state, action: PayloadAction<string>) {
      const product = state.items.find((p) => matchesProductId(p, action.payload));
      if (product) {
        product.status = product.status === 'active' ? 'archived' : 'active';
        if (product.status === 'active') {
          recordPublishedOverride(state, product, true);
        }
      }
    },

    // Quick update stock from product list
    quickUpdateStock(
      state,
      action: PayloadAction<{ id: string; newStock: number }>
    ) {
      const { id, newStock } = action.payload;
      const product = state.items.find((p) => p.id === id);
      if (!product) return;

      const diff = newStock - product.stock;
      const previousStock = product.stock;

      product.stock = newStock;
      if (newStock === 0) {
        product.status = 'out_of_stock';
      } else if (product.status === 'out_of_stock') {
        product.status = 'active';
      }

      if (diff !== 0) {
        state.inventoryLogs.unshift({
          id: `log-${Date.now()}`,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          type: diff > 0 ? 'in' : 'out',
          quantity: diff,
          previousStock,
          newStock,
          reason: 'Chỉnh sửa nhanh số tồn tại bảng sản phẩm',
          staffName: 'Admin Shop',
          date: new Date().toISOString().replace('T', ' ').slice(0, 16),
        });
      }
    },

    // Adjust stock from Inventory tab
    adjustStock(
      state,
      action: PayloadAction<{
        productId: string;
        delta: number;
        reason: string;
        type: 'in' | 'out' | 'adjustment';
        warehouseId?: string;
        warehouseName?: string;
      }>
    ) {
      const { productId, delta, reason, type, warehouseId, warehouseName } = action.payload;
      const product = state.items.find((p) => p.id === productId);
      if (!product) return;

      const previousStock = product.stock;
      const newStock = Math.max(0, previousStock + delta);

      product.stock = newStock;
      if (newStock === 0) {
        product.status = 'out_of_stock';
      } else if (product.status === 'out_of_stock') {
        product.status = 'active';
      }

      if (warehouseId) {
        if (!product.warehouseStock) {
          product.warehouseStock = {
            'wh-a1': Math.round(previousStock * 0.5),
            'wh-a2': Math.round(previousStock * 0.3),
            'wh-b1': Math.max(0, previousStock - Math.round(previousStock * 0.5) - Math.round(previousStock * 0.3)),
          };
        }
        const currentWhStock = product.warehouseStock[warehouseId] ?? 0;
        product.warehouseStock[warehouseId] = Math.max(0, currentWhStock + delta);
      }

      state.inventoryLogs.unshift({
        id: `log-${Date.now()}`,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        type,
        quantity: delta,
        previousStock,
        newStock,
        reason: reason || (warehouseName ? `Điều chỉnh tồn tại ${warehouseName}` : 'Phiếu điều chỉnh tồn kho'),
        staffName: 'Admin Shop',
        date: new Date().toISOString().replace('T', ' ').slice(0, 16),
        warehouseId,
        warehouseName,
      });
    },

    // Stock transfer between warehouses
    transferStockBetweenWarehouses(
      state,
      action: PayloadAction<{
        productId: string;
        sku?: string;
        fromWarehouseId: string;
        fromWarehouseName: string;
        toWarehouseId: string;
        toWarehouseName: string;
        quantity: number;
        sourceStockBefore?: number;
        destStockBefore?: number;
        reason?: string;
        staffName?: string;
      }>
    ) {
      const {
        productId,
        sku,
        fromWarehouseId,
        fromWarehouseName,
        toWarehouseId,
        toWarehouseName,
        quantity,
        sourceStockBefore,
        destStockBefore,
        reason,
        staffName,
      } = action.payload;

      const product = state.items.find(
        (p) => matchesProductId(p, productId) || (Boolean(sku) && p.sku === sku)
      );
      if (!product || quantity <= 0) return;

      if (!product.warehouseStock) {
        product.warehouseStock = {};
      }

      const resolveFallbackStock = (whId: string): number => {
        if (typeof product.warehouseStock?.[whId] === 'number') {
          return product.warehouseStock[whId];
        }
        if (whId === 'wh-a1') return Math.round(product.stock * 0.5);
        if (whId === 'wh-a2') return Math.round(product.stock * 0.3);
        if (whId === 'wh-b1') {
          return Math.max(
            0,
            product.stock - Math.round(product.stock * 0.5) - Math.round(product.stock * 0.3)
          );
        }
        return Math.max(quantity, Math.round(product.stock / 3));
      };

      const sourceStock =
        typeof sourceStockBefore === 'number'
          ? Math.max(0, sourceStockBefore)
          : resolveFallbackStock(fromWarehouseId);
      const transferQty = Math.min(sourceStock, quantity);
      if (transferQty <= 0) return;

      const destStock =
        typeof destStockBefore === 'number'
          ? Math.max(0, destStockBefore)
          : typeof product.warehouseStock[toWarehouseId] === 'number'
          ? product.warehouseStock[toWarehouseId]
          : toWarehouseId === 'wh-a1' || toWarehouseId === 'wh-a2' || toWarehouseId === 'wh-b1'
          ? resolveFallbackStock(toWarehouseId)
          : 0;

      product.warehouseStock[fromWarehouseId] = Math.max(0, sourceStock - transferQty);
      product.warehouseStock[toWarehouseId] = destStock + transferQty;

      state.inventoryLogs.unshift({
        id: `log-transfer-${Date.now()}`,
        productId: product.id,
        productName: product.name,
        sku: sku || product.sku,
        type: 'adjustment',
        quantity: transferQty,
        previousStock: product.stock,
        newStock: product.stock,
        reason: reason || `Chuyển ${transferQty} sản phẩm từ [${fromWarehouseName}] sang [${toWarehouseName}]`,
        staffName: staffName || 'Admin / Warehouse Manager',
        date: new Date().toISOString().replace('T', ' ').slice(0, 16),
        warehouseId: fromWarehouseId,
        warehouseName: fromWarehouseName,
        targetWarehouseId: toWarehouseId,
        targetWarehouseName: toWarehouseName,
      });
    },

    // Sync authoritative warehouse inventory fetched from API into Redux products
    syncWarehouseInventoryToProducts(
      state,
      action: PayloadAction<{
        warehouseId: string;
        items: Array<{ productId?: string; sku: string; quantity: number }>;
      }>
    ) {
      const { warehouseId, items } = action.payload;
      if (!warehouseId || warehouseId === 'all') return;

      for (const product of state.items) {
        const matchedItems = items.filter(
          (item) =>
            (Boolean(item.productId) && matchesProductId(product, item.productId!)) ||
            (Boolean(item.sku) && product.sku === item.sku)
        );
        const qty = matchedItems.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
        if (!product.warehouseStock) {
          product.warehouseStock = {};
        }
        product.warehouseStock[warehouseId] = qty;
      }
    },

    // Publish / schedule a product to channels
    publishProduct(
      state,
      action: PayloadAction<{
        productId: string;
        channels: ('shopee' | 'tiktok' | 'lazada' | 'website')[];
        publishMode: 'instant' | 'scheduled';
        scheduledTime?: string;
      }>
    ) {
      const { productId, channels, publishMode, scheduledTime } = action.payload;
      const now = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const product = state.items.find((p) => matchesProductId(p, productId));
      if (!product) return;

      product.channels = channels;
      if (publishMode === 'instant') {
        product.status = 'active';
        product.publishedAt = now;
        if (Array.isArray(product.tags)) {
          product.tags = product.tags.filter((t) => t !== 'draft');
          if (!product.tags.includes('published')) {
            product.tags.push('published');
          }
        }
        recordPublishedOverride(state, product, true);
      } else {
        product.scheduledPublishAt = scheduledTime;
      }
    },

    // Unpublish a product back to draft
    unpublishProduct(state, action: PayloadAction<string>) {
      const product = state.items.find((p) => matchesProductId(p, action.payload));
      if (!product) return;
      product.status = 'draft';
      delete product.publishedAt;
      if (Array.isArray(product.tags)) {
        product.tags = product.tags.filter((t) => t !== 'published');
        if (!product.tags.includes('draft')) {
          product.tags.push('draft');
        }
      }
      recordPublishedOverride(state, product, false);
    },

    // Bulk publish
    bulkPublish(state, action: PayloadAction<string[]>) {
      const now = new Date().toISOString().replace('T', ' ').slice(0, 16);
      state.items.forEach((p) => {
        if (action.payload.some((id) => matchesProductId(p, id))) {
          p.status = 'active';
          p.publishedAt = now;
          if (Array.isArray(p.tags)) {
            p.tags = p.tags.filter((t) => t !== 'draft');
            if (!p.tags.includes('published')) {
              p.tags.push('published');
            }
          }
          recordPublishedOverride(state, p, true);
        }
      });
    },

    // Bulk unpublish
    bulkUnpublish(state, action: PayloadAction<string[]>) {
      state.items.forEach((p) => {
        if (action.payload.some((id) => matchesProductId(p, id))) {
          p.status = 'draft';
          delete p.publishedAt;
          if (Array.isArray(p.tags)) {
            p.tags = p.tags.filter((t) => t !== 'published');
            if (!p.tags.includes('draft')) {
              p.tags.push('draft');
            }
          }
          recordPublishedOverride(state, p, false);
        }
      });
    },

    // Bulk update status
    bulkUpdateStatus(
      state,
      action: PayloadAction<{ ids: string[]; status: ProductStatus }>
    ) {
      const { ids, status } = action.payload;
      state.items.forEach((p) => {
        if (ids.some((id) => matchesProductId(p, id))) {
          p.status = status;
          if (status === 'active') {
            recordPublishedOverride(state, p, true);
          } else if (status === 'draft') {
            recordPublishedOverride(state, p, false);
          }
        }
      });
    },

    // Bulk delete
    bulkDelete(state, action: PayloadAction<string[]>) {
      state.items = state.items.filter(
        (p) => !action.payload.some((id) => matchesProductId(p, id))
      );
    },

    // Sync all products fetched from /v1/api/product/spu/all/list
    setAllProducts(state, action: PayloadAction<Product[]>) {
      const overrides = state.publishedOverrides || {};
      const nextItems = action.payload
        .map(sanitizeProduct)
        .map((p) => mergePreservedMedia(p, state.items))
        .map((p) => {
          if (isProductExplicitlyUnpublished(p, overrides)) {
            return { ...p, status: 'draft' as ProductStatus };
          }
          if (isProductPublishedByOverride(p, overrides)) {
            return { ...p, status: 'active' as ProductStatus };
          }
          return p;
        });

      const deduped = new Map<string, Product>();
      for (const item of nextItems) {
        const key = item.spu_id || item.id;
        if (!deduped.has(key)) {
          deduped.set(key, item);
        }
      }
      state.items = Array.from(deduped.values());
    },

    // Sync drafted products fetched from /v1/api/product/spu/drafted/list
    setDraftedProducts(state, action: PayloadAction<Product[]>) {
      const overrides = state.publishedOverrides || {};
      const adjustedIncoming = action.payload
        .map(sanitizeProduct)
        .map((p) => mergePreservedMedia(p, state.items))
        .map((p) =>
          isProductPublishedByOverride(p, overrides)
            ? { ...p, status: 'active' as ProductStatus }
            : p
        );
      const incomingKeys = new Set<string>();
      adjustedIncoming.forEach((p) => {
        incomingKeys.add(p.id);
        if (p.product_id) incomingKeys.add(p.product_id);
        if (p.spu_id) incomingKeys.add(p.spu_id);
      });
      const nonDraftItems = state.items.filter(
        (p) =>
          p.status !== 'draft' &&
          !incomingKeys.has(p.id) &&
          !(p.product_id && incomingKeys.has(p.product_id)) &&
          !(p.spu_id && incomingKeys.has(p.spu_id))
      );
      state.items = [...nonDraftItems, ...adjustedIncoming];
    },

    // Sync published products fetched from /v1/api/product/spu/published/list
    setPublishedProducts(state, action: PayloadAction<Product[]>) {
      const overrides = state.publishedOverrides || {};
      const sanitizedIncoming = action.payload
        .map(sanitizeProduct)
        .map((p) => mergePreservedMedia(p, state.items))
        .filter((p) => !isProductExplicitlyUnpublished(p, overrides));
      const incomingKeys = new Set<string>();
      sanitizedIncoming.forEach((p) => {
        incomingKeys.add(p.id);
        if (p.product_id) incomingKeys.add(p.product_id);
        if (p.spu_id) incomingKeys.add(p.spu_id);
      });
      const draftItems = state.items.filter(
        (p) =>
          p.status === 'draft' &&
          !incomingKeys.has(p.id) &&
          !(p.product_id && incomingKeys.has(p.product_id)) &&
          !(p.spu_id && incomingKeys.has(p.spu_id))
      );
      state.items = [...sanitizedIncoming, ...draftItems];
    },

    // Merge paginated products into Redux store without dropping previously loaded pages
    mergeProducts(state, action: PayloadAction<Product[]>) {
      for (const rawItem of action.payload) {
        const sanitized = mergePreservedMedia(sanitizeProduct(rawItem), state.items);
        const existingIdx = state.items.findIndex(
          (p) =>
            p.id === sanitized.id ||
            (Boolean(sanitized.product_id) && matchesProductId(p, sanitized.product_id!)) ||
            (Boolean(sanitized.spu_id) && matchesProductId(p, sanitized.spu_id!))
        );
        if (existingIdx !== -1) {
          state.items[existingIdx] = sanitized;
        } else {
          state.items.push(sanitized);
        }
      }
    },

    // Drag and Drop reorder products by priority
    reorderProducts(
      state,
      action: PayloadAction<Product[] | { sourceId: string; targetId: string } | { sourceIndex: number; destinationIndex: number }>
    ) {
      const payload = action.payload;
      if (Array.isArray(payload)) {
        state.items = payload.map((p, idx) => ({
          ...p,
          priority: idx + 1,
        }));
        return;
      }

      let srcIdx = -1;
      let destIdx = -1;

      if ('sourceIndex' in payload && 'destinationIndex' in payload) {
        srcIdx = payload.sourceIndex;
        destIdx = payload.destinationIndex;
      } else if ('sourceId' in payload && 'targetId' in payload) {
        srcIdx = state.items.findIndex((p) => matchesProductId(p, payload.sourceId));
        destIdx = state.items.findIndex((p) => matchesProductId(p, payload.targetId));
      }

      if (
        srcIdx >= 0 &&
        destIdx >= 0 &&
        srcIdx !== destIdx &&
        srcIdx < state.items.length &&
        destIdx < state.items.length
      ) {
        const [moved] = state.items.splice(srcIdx, 1);
        state.items.splice(destIdx, 0, moved);
        state.items.forEach((p, idx) => {
          p.priority = idx + 1;
        });
      }
    },
  },
});

export const {
  addProduct,
  updateProduct,
  deleteProduct,
  duplicateProduct,
  toggleStatus,
  quickUpdateStock,
  adjustStock,
  transferStockBetweenWarehouses,
  syncWarehouseInventoryToProducts,
  publishProduct,
  unpublishProduct,
  bulkPublish,
  bulkUnpublish,
  bulkUpdateStatus,
  bulkDelete,
  setAllProducts,
  setDraftedProducts,
  setPublishedProducts,
  mergeProducts,
  reorderProducts,
} = productsSlice.actions;

export default productsSlice.reducer;
