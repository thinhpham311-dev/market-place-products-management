'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useHydrated } from '@/store/StoreProvider';
import { useAppDispatch } from '@/store/hooks';
import { reorderProducts } from '@/store/slices/productsSlice';
import { showToast } from '@/store/slices/uiSlice';
import { Product, ProductCategory, ProductStatus, ProductFilterState } from '@/types/product';
import { isProductPublished } from '@/services/ProductService';
import {
  buildCategoryTree,
  matchesProductCategoryKeys,
} from '@/services/CategoryService';
import { BulkActionToolbar } from './BulkActionToolbar';
import { ProductFilterBar } from './product-list/ProductFilterBar';
import { ProductTableView } from './product-list/ProductTableView';
import { ProductGridView } from './product-list/ProductGridView';
import { ProductPagination } from './product-list/ProductPagination';
import { ProductEmptyState } from './product-list/ProductEmptyState';
import { ProductListSkeleton } from './product-list/ProductListSkeleton';

const VALID_STATUS_TABS: (ProductStatus | 'all')[] = [
  'all',
  'active',
  'draft',
  'out_of_stock',
  'archived',
];

export interface ServerPaginationConfig {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage?: boolean;
  isLoading?: boolean;
  statusCounts?: {
    all: number;
    active: number;
    out_of_stock: number;
    draft: number;
    archived: number;
  };
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

interface ProductListProps {
  products: Product[];
  categories: ProductCategory[];
  searchQuery: string;
  isLoading?: boolean;
  publishingIds?: Record<string, boolean>;
  unpublishingIds?: Record<string, boolean>;
  serverPagination?: ServerPaginationConfig;
  onSelectProduct: (product: Product) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onDuplicateProduct: (product: Product) => void;
  onToggleStatus: (id: string) => void;
  onOpenPublishModal: (product: Product) => void;
  onUnpublishProduct?: (product: Product) => void;
  onQuickUpdateStock: (id: string, newStock: number) => void;
  onBulkUpdateStatus: (ids: string[], status: ProductStatus) => void;
  onBulkPublish: (ids: string[]) => void;
  onBulkUnpublish?: (ids: string[]) => void;
  onBulkDelete: (ids: string[]) => void;
  onOpenCreateProduct: () => void;
}

export const ProductList: React.FC<ProductListProps> = ({
  products,
  categories,
  searchQuery,
  isLoading = false,
  publishingIds = {},
  unpublishingIds = {},
  serverPagination,
  onSelectProduct,
  onEditProduct,
  onDeleteProduct,
  onDuplicateProduct,
  onToggleStatus,
  onOpenPublishModal,
  onUnpublishProduct,
  onQuickUpdateStock,
  onBulkUpdateStatus,
  onBulkPublish,
  onBulkUnpublish,
  onBulkDelete,
  onOpenCreateProduct,
}) => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isHydrated = useHydrated();

  // Read tab & filters from URL search params after hydration
  const rawTab = isHydrated ? (searchParams.get('tab') as ProductStatus | 'all' | null) : 'all';
  const filterStatus: ProductStatus | 'all' =
    rawTab && VALID_STATUS_TABS.includes(rawTab) ? rawTab : 'all';

  const viewMode: 'table' | 'grid' =
    isHydrated && searchParams.get('view') === 'grid' ? 'grid' : 'table';
  const filterCategory: string = (isHydrated && searchParams.get('category')) || 'all';
  const rawStock = isHydrated ? searchParams.get('stock') : null;
  const filterStockStatus: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' =
    rawStock === 'in_stock' || rawStock === 'low_stock' || rawStock === 'out_of_stock'
      ? rawStock
      : 'all';
  const rawSort = isHydrated
    ? (searchParams.get('sort') as ProductFilterState['sortBy'] | null)
    : null;
  const sortBy: ProductFilterState['sortBy'] = rawSort || 'created';

  const updateUrlParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (v === null) {
          params.delete(k);
        } else {
          params.set(k, v);
        }
      });
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  useEffect(() => {
    if (!searchParams.get('tab')) {
      updateUrlParams({ tab: 'all' });
    }
  }, [searchParams, updateUrlParams]);

  const pageResetParam: Record<string, string | null> = serverPagination
    ? { page: '1' }
    : {};

  const setFilterStatus = (status: ProductStatus | 'all') =>
    updateUrlParams({ tab: status, ...pageResetParam });
  const setViewMode = (mode: 'table' | 'grid') =>
    updateUrlParams({ view: mode === 'table' ? null : mode });
  const setFilterCategory = (cat: string) =>
    updateUrlParams({ category: cat === 'all' ? null : cat, ...pageResetParam });
  const setFilterStockStatus = (stock: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock') =>
    updateUrlParams({ stock: stock === 'all' ? null : stock, ...pageResetParam });
  const setSortBy = (sort: ProductFilterState['sortBy']) =>
    updateUrlParams({ sort: sort === 'created' ? null : sort, ...pageResetParam });

  // Selected product IDs for bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Local pagination (used when serverPagination is not provided)
  const [localPage, setLocalPage] = useState<number>(1);
  const [localPageSize, setLocalPageSize] = useState<number>(10);

  const currentPage = serverPagination ? serverPagination.currentPage : localPage;
  const pageSize = serverPagination ? serverPagination.pageSize : localPageSize;

  const handleSetCurrentPage: React.Dispatch<React.SetStateAction<number>> = useCallback(
    (updater) => {
      if (serverPagination) {
        const nextPage =
          typeof updater === 'function'
            ? updater(serverPagination.currentPage)
            : updater;
        serverPagination.onPageChange(Math.max(1, nextPage));
      } else {
        setLocalPage(updater);
      }
    },
    [serverPagination]
  );

  const handleSetPageSize = useCallback(
    (nextSize: number) => {
      if (serverPagination) {
        serverPagination.onPageSizeChange(nextSize);
      } else {
        setLocalPageSize(nextSize);
        setLocalPage(1);
      }
    },
    [serverPagination]
  );

  // Category keys for hierarchically matching products in selected category & its subcategories
  const selectedCategoryKeys = useMemo(() => {
    if (filterCategory === 'all') return null;
    const tree = buildCategoryTree(categories);

    const findNode = (nodes: ProductCategory[]): ProductCategory | null => {
      for (const n of nodes) {
        if (
          String(n.id) === filterCategory ||
          (n.categoryId !== undefined && String(n.categoryId) === filterCategory)
        ) {
          return n;
        }
        if (n.children && n.children.length > 0) {
          const match = findNode(n.children);
          if (match) return match;
        }
      }
      return null;
    };

    const targetNode = findNode(tree);
    const keys = new Set<string>([filterCategory]);

    const collectKeys = (node: ProductCategory) => {
      keys.add(String(node.id));
      if (node.categoryId !== undefined && node.categoryId !== null) {
        keys.add(String(node.categoryId));
      }
      if (node.name) keys.add(String(node.name).trim().toLowerCase());
      if (node.slug) keys.add(String(node.slug).trim().toLowerCase());
      if (node.children && node.children.length > 0) {
        for (const child of node.children) {
          collectKeys(child);
        }
      }
    };

    if (targetNode) {
      collectKeys(targetNode);
    }

    return keys;
  }, [categories, filterCategory]);

  // Filter & Sort logic
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = p.name.toLowerCase().includes(q);
          const matchSku = p.sku.toLowerCase().includes(q);
          const matchBrand = p.brand.toLowerCase().includes(q);
          const matchBarcode = p.barcode?.toLowerCase().includes(q);
          if (!matchName && !matchSku && !matchBrand && !matchBarcode) return false;
        }

        if (selectedCategoryKeys && !matchesProductCategoryKeys(p, selectedCategoryKeys)) {
          return false;
        }

        if (filterStatus === 'out_of_stock') {
          if (p.status !== 'out_of_stock' && p.stock > 0) return false;
        } else if (filterStatus !== 'all' && p.status !== filterStatus) {
          return false;
        }

        if (filterStockStatus === 'in_stock' && (p.stock <= p.lowStockThreshold || p.stock === 0))
          return false;
        if (filterStockStatus === 'low_stock' && (p.stock > p.lowStockThreshold || p.stock === 0))
          return false;
        if (filterStockStatus === 'out_of_stock' && p.stock > 0) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return (a.priority ?? 9999) - (b.priority ?? 9999);
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'stock') return b.stock - a.stock;
        if (sortBy === 'sold') return b.soldCount - a.soldCount;
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [products, searchQuery, selectedCategoryKeys, filterStatus, filterStockStatus, sortBy]);

  const handleReorderProducts = (sourceId: string, targetId: string) => {
    dispatch(reorderProducts({ sourceId, targetId }));
    if (sortBy !== 'priority') {
      setSortBy('priority');
    }
    dispatch(showToast('Đã cập nhật thứ tự ưu tiên của sản phẩm!'));
  };

  // Paginated slice (skip slicing when backend already paginated the current page)
  const totalPages = serverPagination
    ? Math.max(1, serverPagination.totalPages)
    : Math.ceil(filteredProducts.length / pageSize) || 1;

  const paginatedProducts = useMemo(() => {
    if (serverPagination) {
      return filteredProducts;
    }
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize, serverPagination]);

  const effectiveTotalItems = serverPagination
    ? Math.max(serverPagination.totalItems, filteredProducts.length)
    : filteredProducts.length;

  // Bulk Selection Handlers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(paginatedProducts.map((p) => p.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isAllSelected =
    paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedIds.includes(p.id));

  const canDeleteSelected = useMemo(() => {
    if (selectedIds.length === 0) return false;
    const selectedProducts = products.filter((p) => selectedIds.includes(p.id));
    return (
      selectedProducts.length > 0 &&
      selectedProducts.every((p) => !isProductPublished(p))
    );
  }, [products, selectedIds]);

  // Status counters for tab filters (prefer true global server counts when serverPagination is active)
  const statusCounts = useMemo(() => {
    if (serverPagination?.statusCounts) {
      return serverPagination.statusCounts;
    }
    return {
      all: products.length,
      active: products.filter((p) => p.status === 'active').length,
      out_of_stock: products.filter((p) => p.status === 'out_of_stock' || p.stock === 0).length,
      draft: products.filter((p) => p.status === 'draft').length,
      archived: products.filter((p) => p.status === 'archived').length,
    };
  }, [products, serverPagination]);

  const isWaiting = Boolean(isLoading || serverPagination?.isLoading);

  return (
    <div className="space-y-4">
      <ProductFilterBar
        filterStatus={filterStatus}
        setFilterStatus={setFilterStatus}
        statusCounts={statusCounts}
        viewMode={viewMode}
        setViewMode={setViewMode}
        filterCategory={filterCategory}
        setFilterCategory={setFilterCategory}
        categories={categories}
        products={products}
        filterStockStatus={filterStockStatus}
        setFilterStockStatus={setFilterStockStatus}
        sortBy={sortBy}
        setSortBy={setSortBy}
        onResetPage={() => {
          if (!serverPagination) {
            setLocalPage(1);
          }
        }}
        onResetFilters={() => {
          updateUrlParams({ tab: 'all', category: null, stock: null, sort: null, ...pageResetParam });
          if (!serverPagination) setLocalPage(1);
        }}
      />

      {isWaiting ? (
        <ProductListSkeleton
          viewMode={viewMode}
          count={Math.min(Math.max(pageSize, 5), 10)}
        />
      ) : paginatedProducts.length === 0 ? (
        <ProductEmptyState
          onClearFilters={() => {
            updateUrlParams({ tab: 'all', category: null, stock: null, ...pageResetParam });
            if (!serverPagination) setLocalPage(1);
          }}
          onOpenCreateProduct={onOpenCreateProduct}
        />
      ) : viewMode === 'table' ? (
        <ProductTableView
          products={paginatedProducts}
          selectedIds={selectedIds}
          isAllSelected={isAllSelected}
          publishingIds={publishingIds}
          unpublishingIds={unpublishingIds}
          onSelectAll={handleSelectAll}
          onToggleSelect={handleToggleSelect}
          onSelectProduct={onSelectProduct}
          onEditProduct={onEditProduct}
          onDeleteProduct={onDeleteProduct}
          onDuplicateProduct={onDuplicateProduct}
          onToggleStatus={onToggleStatus}
          onOpenPublishModal={onOpenPublishModal}
          onUnpublishProduct={onUnpublishProduct}
          onQuickUpdateStock={onQuickUpdateStock}
          onReorder={handleReorderProducts}
        />
      ) : (
        <ProductGridView
          products={paginatedProducts}
          selectedIds={selectedIds}
          publishingIds={publishingIds}
          unpublishingIds={unpublishingIds}
          onToggleSelect={handleToggleSelect}
          onSelectProduct={onSelectProduct}
          onEditProduct={onEditProduct}
          onDeleteProduct={onDeleteProduct}
          onOpenPublishModal={onOpenPublishModal}
          onUnpublishProduct={onUnpublishProduct}
          onReorder={handleReorderProducts}
        />
      )}

      <ProductPagination
        totalItems={effectiveTotalItems}
        pageSize={pageSize}
        setPageSize={handleSetPageSize}
        currentPage={currentPage}
        setCurrentPage={handleSetCurrentPage}
        totalPages={totalPages}
        hasNextPage={serverPagination?.hasNextPage}
        isLoading={isWaiting}
      />

      <BulkActionToolbar
        selectedCount={selectedIds.length}
        canDeleteSelected={canDeleteSelected}
        onClearSelection={() => setSelectedIds([])}
        onUpdateStatus={(status) => {
          onBulkUpdateStatus(selectedIds, status);
          setSelectedIds([]);
        }}
        onBulkPublish={() => {
          onBulkPublish(selectedIds);
          setSelectedIds([]);
        }}
        onBulkUnpublish={
          onBulkUnpublish
            ? () => {
                onBulkUnpublish(selectedIds);
                setSelectedIds([]);
              }
            : undefined
        }
        onDeleteSelected={() => {
          onBulkDelete(selectedIds);
          setSelectedIds([]);
        }}
        onExportSelected={() => {
          alert(`Đã xuất ${selectedIds.length} sản phẩm ra file Excel thành công!`);
          setSelectedIds([]);
        }}
      />
    </div>
  );
};
