'use client';

import { Suspense } from 'react';
import { useProductsPage } from '@/hooks/useProductsPage';
import { ProductList } from '@/components/dashboard/ProductList';
import { ProductsPageFallbackSkeleton } from '@/components/dashboard/product-list/ProductListSkeleton';
import { DeleteProductModal } from '@/components/dashboard/products/DeleteProductModal';
import { AccessDenied } from '@/components/ui/AccessDenied';
import { Skeleton } from '@/components/ui/Skeleton';
import { Icons } from '@/components/ui/Icons';
import { Button } from '@/components/ui/Button';

function ProductsPageContent() {
  const vm = useProductsPage();

  if (!vm.canAccess) {
    return (
      <AccessDenied
        featureName="Quản lý Sản phẩm"
        restrictedRole="CATEGORY_MANAGER"
        description="Tài khoản có vai trò CATEGORY_MANAGER chỉ được phân quyền quản lý Danh mục & Thương hiệu, không có quyền truy cập vào các trang Quản lý Sản phẩm và Tồn kho."
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2 flex-wrap">
            <span>{vm.t('products.page_title')}</span>
            {vm.isListWaiting && vm.fetchedPageProducts === null ? (
              <Skeleton className="inline-block h-6 w-12 rounded-lg align-middle" />
            ) : (
              <span>({vm.headerCount})</span>
            )}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {vm.t('products.page_subtitle')}
            </p>
            {vm.fetchedPageProducts !== null && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                /v1/api/product/spu/all/list • limit={vm.pageSize} • page={vm.currentPage}
              </span>
            )}
            {vm.isWarehouseFiltered && vm.activeWarehouse && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Icons.Boxes size={12} />
                Kho: [{vm.activeWarehouse.code}] {vm.activeWarehouse.name}
                <button
                  type="button"
                  onClick={vm.handleClearWarehouseFilter}
                  className="ml-1 underline hover:text-emerald-900 dark:hover:text-emerald-100 cursor-pointer"
                >
                  Tất cả kho
                </button>
              </span>
            )}
          </div>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={<Icons.Plus size={16} />}
          onClick={vm.handleOpenCreate}
        >
          {vm.t('products.create_new')}
        </Button>
      </div>

      <ProductList
        products={vm.visiblePageProducts}
        categories={vm.categories}
        searchQuery={vm.globalSearch}
        isLoading={vm.isListWaiting}
        publishingIds={vm.publishingIds}
        unpublishingIds={vm.unpublishingIds}
        serverPagination={
          vm.isWarehouseFiltered
            ? undefined
            : {
                currentPage: vm.currentPage,
                pageSize: vm.pageSize,
                totalItems: vm.serverMeta.totalItems,
                totalPages: vm.serverMeta.totalPages,
                hasNextPage: vm.serverMeta.hasNextPage,
                isLoading: vm.isListWaiting,
                statusCounts: vm.serverMeta.statusCounts,
                onPageChange: vm.handlePageChange,
                onPageSizeChange: vm.handlePageSizeChange,
              }
        }
        onSelectProduct={vm.handleOpenDetail}
        onEditProduct={vm.handleOpenEdit}
        onDeleteProduct={vm.handleDeleteProduct}
        onDuplicateProduct={vm.handleDuplicateProduct}
        onToggleStatus={vm.handleToggleStatus}
        onOpenPublishModal={vm.handleOpenPublish}
        onUnpublishProduct={vm.handleUnpublish}
        onQuickUpdateStock={vm.handleQuickUpdateStock}
        onBulkUpdateStatus={vm.handleBulkUpdateStatus}
        onBulkPublish={vm.handleBulkPublish}
        onBulkUnpublish={vm.handleBulkUnpublish}
        onBulkDelete={vm.handleBulkDelete}
        onOpenCreateProduct={vm.handleOpenCreate}
      />

      <DeleteProductModal
        isOpen={vm.pendingDeleteIds.length > 0}
        productsToDelete={vm.productsToDelete}
        onClose={() => vm.setPendingDeleteIds([])}
        onConfirm={vm.handleConfirmDelete}
      />
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<ProductsPageFallbackSkeleton />}>
      <ProductsPageContent />
    </Suspense>
  );
}
