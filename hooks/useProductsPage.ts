'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { showErrorToast, showToast } from '@/store/slices/uiSlice';
import {
  deleteProduct,
  duplicateProduct,
  quickUpdateStock,
  publishProduct,
  unpublishProduct,
  bulkPublish,
  bulkUnpublish,
  bulkUpdateStatus,
  bulkDelete,
  setAllProducts,
  mergeProducts,
  syncWarehouseInventoryToProducts,
} from '@/store/slices/productsSlice';
import { setActiveWarehouse } from '@/store/slices/scopeSlice';
import { WarehouseService } from '@/services/WarehouseService';
import { WarehouseInventoryItem } from '@/types/warehouse';
import {
  apiGetAllSpuList,
  apiPublishSpu,
  apiUnpublishSpu,
  extractSpuArray,
  extractSpuPaginationMeta,
  isProductPublished,
  mapSpuToProduct,
} from '@/services/ProductService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useHydrated } from '@/store/StoreProvider';
import { Product, ProductStatus } from '@/types/product';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useProductInventoryPermission } from '@/lib/auth/permissions';

const ALLOWED_LIMITS = [5, 10, 25, 50, 100] as const;

function parsePositiveInt(val: string | null, fallback: number): number {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export function useProductsPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isHydrated = useHydrated();
  const { t } = useTranslation();
  const { canAccess } = useProductInventoryPermission();

  const products = useAppSelector((s) => s.products.items);
  const categories = useAppSelector((s) => s.categories.items);
  const globalSearch = useAppSelector((s) => s.ui.globalSearch);
  const { warehouses, activeWarehouseId } = useAppSelector((s) => s.scope);
  const activeWarehouse = warehouses.find((w) => w.id === activeWarehouseId);
  const signedIn = useAppSelector((s) => s.auth.session.signedIn);
  const accessToken = useAppSelector((s) => s.auth.session.token);
  const userId = useAppSelector((s) => s.auth.user?.id);

  const activeTab = isHydrated ? searchParams.get('tab') || 'all' : 'all';
  const currentPage = isHydrated ? parsePositiveInt(searchParams.get('page'), 1) : 1;
  const rawLimit = isHydrated ? parsePositiveInt(searchParams.get('limit'), 10) : 10;
  const pageSize = (ALLOWED_LIMITS as readonly number[]).includes(rawLimit) ? rawLimit : 10;

  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([]);
  const [publishingIds, setPublishingIds] = useState<Record<string, boolean>>({});
  const [unpublishingIds, setUnpublishingIds] = useState<Record<string, boolean>>({});

  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string>('');
  const [fetchedPageProducts, setFetchedPageProducts] = useState<Product[] | null>(null);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [whInventoryState, setWhInventoryState] = useState<{
    warehouseId: string;
    items: WarehouseInventoryItem[];
    loaded: boolean;
  } | null>(null);
  const [serverMeta, setServerMeta] = useState<{
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    statusCounts?: {
      all: number;
      active: number;
      out_of_stock: number;
      draft: number;
      archived: number;
    };
  }>({
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
  });

  const updatePaginationUrl = useCallback(
    (nextPage: number, nextLimit: number) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('page', String(Math.max(1, nextPage)));
      params.set('limit', String(nextLimit));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const handlePageChange = useCallback(
    (nextPage: number) => {
      updatePaginationUrl(nextPage, pageSize);
    },
    [updatePaginationUrl, pageSize]
  );

  const handlePageSizeChange = useCallback(
    (nextSize: number) => {
      updatePaginationUrl(1, nextSize);
    },
    [updatePaginationUrl]
  );

  const canFetch = isHydrated && signedIn && Boolean(accessToken) && canAccess;
  const requestKey = `${userId || ''}:${activeTab}:${currentPage}:${pageSize}:${refreshTick}`;
  const isFetchingPage = canFetch && loadedRequestKey !== requestKey;
  const isListWaiting = !isHydrated || isFetchingPage;

  const triggerRefetch = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!canFetch) return;
    let cancelled = false;
    const reqKey = requestKey;
    const offset = (currentPage - 1) * pageSize;

    apiGetAllSpuList({
      limit: pageSize,
      page: currentPage,
      ...(activeTab !== 'all' ? { status: activeTab } : {}),
    })
      .then((res) => {
        if (cancelled) return;
        const raw = extractSpuArray(res.data) ?? [];
        const meta = extractSpuPaginationMeta(res.data);

        const mapped = raw.map((item, idx) =>
          mapSpuToProduct(item, offset + idx, 'active')
        );

        const dedupedMap = new Map<string, Product>();
        for (const item of mapped) {
          const uniqueKey = item.spu_id || item.id;
          if (!dedupedMap.has(uniqueKey)) {
            dedupedMap.set(uniqueKey, item);
          }
        }
        const pageItems = Array.from(dedupedMap.values());

        if (currentPage === 1 && activeTab === 'all') {
          dispatch(setAllProducts(pageItems));
        } else if (pageItems.length > 0) {
          dispatch(mergeProducts(pageItems));
        }

        setFetchedPageProducts(pageItems);

        const nextStatusCounts =
          meta.allCount !== null
            ? {
                all: meta.allCount,
                active: meta.publishedCount ?? 0,
                draft: meta.draftedCount ?? 0,
                out_of_stock: meta.outOfStockCount ?? 0,
                archived: meta.archivedCount ?? 0,
              }
            : undefined;

        if (meta.total !== null) {
          const computedTotalPages =
            meta.totalPages ?? Math.max(1, Math.ceil(meta.total / pageSize));
          setServerMeta({
            totalItems: meta.total,
            totalPages: Math.max(1, computedTotalPages),
            hasNextPage:
              meta.hasNextPage !== null
                ? meta.hasNextPage
                : currentPage < computedTotalPages,
            statusCounts: nextStatusCounts,
          });
        } else {
          const hasNext = pageItems.length >= pageSize;
          setServerMeta({
            totalItems:
              currentPage === 1
                ? pageItems.length
                : offset + pageItems.length,
            totalPages: hasNext ? currentPage + 1 : currentPage,
            hasNextPage: hasNext,
            statusCounts: nextStatusCounts,
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        dispatch(
          showErrorToast(
            getApiErrorMessage(
              err,
              'Không thể tải danh sách sản phẩm từ /v1/api/product/spu/all/list.'
            )
          )
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedRequestKey(reqKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [canFetch, requestKey, activeTab, currentPage, pageSize, dispatch]);

  const isWarehouseFiltered = activeWarehouseId !== 'all';
  const isCurrentWhInventoryLoaded =
    isWarehouseFiltered &&
    whInventoryState?.warehouseId === activeWarehouseId &&
    whInventoryState.loaded;
  const isFetchingWhInventory =
    isWarehouseFiltered && whInventoryState?.warehouseId !== activeWarehouseId;

  useEffect(() => {
    if (!canFetch || !isWarehouseFiltered) return;
    let cancelled = false;
    const targetWhId = activeWarehouseId;

    const loadWhInventory = async () => {
      try {
        const items = await WarehouseService.getWarehouseInventory(targetWhId, { limit: 200 });
        if (cancelled) return;
        setWhInventoryState({ warehouseId: targetWhId, items, loaded: true });
        dispatch(
          syncWarehouseInventoryToProducts({
            warehouseId: targetWhId,
            items: items.map((item) => ({
              productId: item.productId || undefined,
              sku: item.sku,
              quantity: item.quantity,
            })),
          })
        );
      } catch {
        if (!cancelled) {
          setWhInventoryState({ warehouseId: targetWhId, items: [], loaded: false });
        }
      }
    };

    void loadWhInventory();
    return () => {
      cancelled = true;
    };
  }, [canFetch, isWarehouseFiltered, activeWarehouseId, refreshTick, dispatch]);

  const visiblePageProducts = useMemo(() => {
    const deletedSet = new Set(deletedIds);
    const baseList = (() => {
      if (fetchedPageProducts === null) {
        return products.filter((p) => !deletedSet.has(p.id)).slice(0, pageSize);
      }
      const reduxById = new Map<string, Product>();
      for (const p of products) {
        reduxById.set(p.id, p);
      }
      return fetchedPageProducts
        .filter((item) => !deletedSet.has(item.id))
        .map((item) => reduxById.get(item.id) || item);
    })();

    if (!isWarehouseFiltered) {
      return baseList;
    }

    if (isCurrentWhInventoryLoaded) {
      const activeItems = whInventoryState.items.filter((item) => item.quantity > 0);
      const poolById = new Map<string, Product>();
      for (const p of products) {
        if (!deletedSet.has(p.id)) poolById.set(p.id, p);
      }
      for (const p of baseList) {
        poolById.set(p.id, p);
      }
      const catalogPool = Array.from(poolById.values());

      const matchedProducts: Product[] = [];
      const matchedItemIds = new Set<string>();

      for (const prod of catalogPool) {
        const matched = activeItems.filter(
          (item) =>
            (Boolean(item.productId) &&
              (item.productId === prod.id ||
                item.productId === prod.product_id ||
                item.productId === prod.spu_id)) ||
            item.sku === prod.sku
        );
        if (matched.length > 0) {
          matched.forEach((m) => matchedItemIds.add(m.id));
          const qty = matched.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
          if (qty > 0) {
            matchedProducts.push({ ...prod, stock: qty });
          }
        }
      }

      // Include any warehouse API inventory items not yet in the loaded catalog page
      for (const item of activeItems) {
        if (matchedItemIds.has(item.id)) continue;
        matchedProducts.push({
          id: item.productId || item.id,
          product_id: item.productId || undefined,
          spu_id: item.productId || undefined,
          sku: item.sku,
          name: item.productName,
          slug: item.sku.toLowerCase(),
          description: '',
          category: item.category || 'Kho hàng',
          categoryId: '',
          brand: '',
          tags: [],
          price: item.unitCost || 0,
          costPrice: item.unitCost || 0,
          stock: item.quantity,
          lowStockThreshold: item.lowStockThreshold,
          warehouseLocation: item.location,
          warehouseStock: { [item.warehouseId]: item.quantity },
          thumbnail: item.thumbnail || '',
          images: item.thumbnail ? [item.thumbnail] : [],
          status: 'active',
          soldCount: 0,
          rating: 0,
          reviewCount: 0,
          revenue: 0,
          hasVariants: false,
          channels: ['website'],
          createdAt: item.updatedAt || new Date().toISOString(),
          updatedAt: item.updatedAt || new Date().toISOString(),
        });
      }

      return matchedProducts;
    }

    // Fallback when warehouse API isn't available (e.g. demo warehouse): filter by local warehouseStock
    return baseList
      .map((prod) => {
        if (prod.warehouseStock && typeof prod.warehouseStock[activeWarehouseId] === 'number') {
          return { ...prod, stock: prod.warehouseStock[activeWarehouseId] };
        }
        return prod;
      })
      .filter((prod) => {
        if (prod.warehouseStock && typeof prod.warehouseStock[activeWarehouseId] === 'number') {
          return prod.warehouseStock[activeWarehouseId] > 0;
        }
        return prod.stock > 0;
      });
  }, [
    fetchedPageProducts,
    products,
    pageSize,
    deletedIds,
    isWarehouseFiltered,
    isCurrentWhInventoryLoaded,
    whInventoryState,
    activeWarehouseId,
  ]);

  const handleOpenCreate = () => router.push('/products/new');
  const handleOpenEdit = (product: Product) => router.push(`/products/${product.id}/edit`);
  const handleOpenDetail = (product: Product) => router.push(`/products/${product.id}`);

  const handleOpenPublish = async (product: Product) => {
    if (publishingIds[product.id] || unpublishingIds[product.id]) return;

    setPublishingIds((prev) => ({ ...prev, [product.id]: true }));
    try {
      await apiPublishSpu(product);
      dispatch(
        publishProduct({
          productId: product.id,
          channels: product.channels?.length ? product.channels : ['website'],
          publishMode: 'instant',
        })
      );
      setFetchedPageProducts((prev) =>
        prev
          ? prev.map((item) =>
              item.id === product.id
                ? { ...item, status: 'active' as ProductStatus }
                : item
            )
          : prev
      );
      dispatch(showToast(`Đã xuất bản sản phẩm "${product.name}" thành công!`));
      triggerRefetch();
    } catch (error: unknown) {
      dispatch(showErrorToast(getApiErrorMessage(error)));
    } finally {
      setPublishingIds((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
    }
  };

  const handleUnpublish = async (product: Product) => {
    if (unpublishingIds[product.id] || publishingIds[product.id]) return;

    setUnpublishingIds((prev) => ({ ...prev, [product.id]: true }));
    try {
      await apiUnpublishSpu(product);
      dispatch(unpublishProduct(product.id));
      setFetchedPageProducts((prev) =>
        prev
          ? prev.map((item) =>
              item.id === product.id
                ? { ...item, status: 'draft' as ProductStatus }
                : item
            )
          : prev
      );
      dispatch(showToast(`Đã gỡ xuất bản sản phẩm "${product.name}" thành công!`));
      triggerRefetch();
    } catch (error: unknown) {
      dispatch(showErrorToast(getApiErrorMessage(error)));
    } finally {
      setUnpublishingIds((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
    }
  };

  const handleDeleteProduct = (id: string) => {
    const target = products.find((p) => p.id === id);
    if (target && isProductPublished(target)) return;
    setPendingDeleteIds([id]);
  };

  const handleBulkDelete = (ids: string[]) => {
    const deletableIds = ids.filter((id) => {
      const target = products.find((p) => p.id === id);
      return target && !isProductPublished(target);
    });
    if (deletableIds.length > 0) {
      setPendingDeleteIds(deletableIds);
    }
  };

  const handleConfirmDelete = () => {
    if (pendingDeleteIds.length === 1) {
      dispatch(deleteProduct(pendingDeleteIds[0]));
      dispatch(showToast(t('delete_modal.success_toast')));
    } else if (pendingDeleteIds.length > 1) {
      dispatch(bulkDelete(pendingDeleteIds));
      dispatch(showToast(`Đã xóa ${pendingDeleteIds.length} sản phẩm thành công.`));
    }
    setDeletedIds((prev) => Array.from(new Set([...prev, ...pendingDeleteIds])));
    setFetchedPageProducts((prev) =>
      prev ? prev.filter((item) => !pendingDeleteIds.includes(item.id)) : prev
    );
    setPendingDeleteIds([]);
  };

  const productsToDelete = products.filter((p) => pendingDeleteIds.includes(p.id));

  const handleDuplicateProduct = (product: Product) => {
    dispatch(duplicateProduct(product));
    dispatch(showToast(`Đã nhân bản "${product.name}" thành bản nháp thành công!`));
  };

  const handleToggleStatus = async (id: string) => {
    const target = products.find((p) => p.id === id);
    if (!target || publishingIds[id] || unpublishingIds[id]) return;

    const isCurrentlyPublished = target.status === 'active' || isProductPublished(target);
    if (isCurrentlyPublished) {
      await handleUnpublish(target);
      return;
    }

    await handleOpenPublish(target);
  };

  const handleQuickUpdateStock = (id: string, newStock: number) => {
    const target = products.find((p) => p.id === id);
    if (!target) return;
    dispatch(quickUpdateStock({ id, newStock }));
    dispatch(showToast(`Đã cập nhật tồn kho "${target.name}" thành ${newStock}.`));
  };

  const handleBulkPublish = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      await Promise.all(
        ids.map((id) => {
          const target = products.find((p) => p.id === id);
          return apiPublishSpu(target || id);
        })
      );
      dispatch(bulkPublish(ids));
      dispatch(showToast(`Đã xuất bản hàng loạt ${ids.length} sản phẩm thành công!`));
      triggerRefetch();
    } catch (error: unknown) {
      dispatch(showErrorToast(getApiErrorMessage(error)));
    }
  };

  const handleBulkUnpublish = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      await Promise.all(
        ids.map((id) => {
          const target = products.find((p) => p.id === id);
          return apiUnpublishSpu(target || id);
        })
      );
      dispatch(bulkUnpublish(ids));
      dispatch(showToast(`Đã gỡ xuất bản hàng loạt ${ids.length} sản phẩm thành công!`));
      triggerRefetch();
    } catch (error: unknown) {
      dispatch(showErrorToast(getApiErrorMessage(error)));
    }
  };

  const handleBulkUpdateStatus = async (ids: string[], status: ProductStatus) => {
    if (status === 'active') {
      await handleBulkPublish(ids);
      return;
    }
    if (status === 'draft') {
      await handleBulkUnpublish(ids);
      return;
    }
    dispatch(bulkUpdateStatus({ ids, status }));
    dispatch(showToast(`Đã cập nhật trạng thái cho ${ids.length} sản phẩm.`));
  };

  const handleClearWarehouseFilter = useCallback(() => {
    dispatch(setActiveWarehouse('all'));
  }, [dispatch]);

  const headerCount = isWarehouseFiltered
    ? visiblePageProducts.length
    : serverMeta.statusCounts?.all ?? Math.max(serverMeta.totalItems, visiblePageProducts.length);

  return {
    t,
    canAccess,
    categories,
    globalSearch,
    activeWarehouse,
    isWarehouseFiltered,
    handleClearWarehouseFilter,
    currentPage,
    pageSize,
    pendingDeleteIds,
    setPendingDeleteIds,
    productsToDelete,
    publishingIds,
    unpublishingIds,
    fetchedPageProducts,
    serverMeta,
    isListWaiting: isListWaiting || isFetchingWhInventory,
    visiblePageProducts,
    headerCount,
    handlePageChange,
    handlePageSizeChange,
    handleOpenCreate,
    handleOpenEdit,
    handleOpenDetail,
    handleOpenPublish,
    handleUnpublish,
    handleDeleteProduct,
    handleBulkDelete,
    handleConfirmDelete,
    handleDuplicateProduct,
    handleToggleStatus,
    handleQuickUpdateStock,
    handleBulkUpdateStatus,
    handleBulkPublish,
    handleBulkUnpublish,
  };
}
