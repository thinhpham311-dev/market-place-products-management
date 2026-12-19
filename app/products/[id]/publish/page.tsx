'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { syncAllSpuProducts } from '@/lib/sync/spuSync';
import { ProductPublishView } from '@/components/dashboard/products/ProductPublishView';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { AccessDenied } from '@/components/ui/AccessDenied';
import { useProductInventoryPermission } from '@/lib/auth/permissions';

function PublishProductPageContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { canAccess } = useProductInventoryPermission();
  const product = useAppSelector((s) =>
    s.products.items.find(
      (p) => p.id === id || p.product_id === id || p.spu_id === id || p.sku === id
    )
  );
  const [hasLoadedRemote, setHasLoadedRemote] = useState(false);
  const isLoadingProduct = !product && !hasLoadedRemote;

  useEffect(() => {
    if (product || hasLoadedRemote) return;
    let cancelled = false;
    void syncAllSpuProducts(dispatch, () => cancelled).finally(() => {
      if (!cancelled) {
        setHasLoadedRemote(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [product, hasLoadedRemote, dispatch]);

  if (!canAccess) {
    return (
      <AccessDenied
        featureName="Xuất bản sản phẩm"
        restrictedRole="CATEGORY_MANAGER"
        description="Tài khoản có vai trò CATEGORY_MANAGER chỉ được phân quyền quản lý Danh mục & Thương hiệu, không có quyền truy cập vào các trang Quản lý Sản phẩm và Tồn kho."
      />
    );
  }

  if (!product) {
    if (isLoadingProduct) {
      return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 text-center shadow-sm max-w-xl mx-auto animate-pulse">
          <div className="w-14 h-14 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Icons.RefreshCw size={28} className="animate-spin text-indigo-500" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Đang tải dữ liệu sản phẩm...
          </h2>
          <p className="text-xs text-slate-500 mt-1">Vui lòng đợi trong giây lát.</p>
        </div>
      );
    }

    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 text-center shadow-sm max-w-xl mx-auto">
        <div className="w-14 h-14 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Icons.Package size={28} />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Không tìm thấy sản phẩm
        </h2>
        <p className="text-xs text-slate-500 mt-1 mb-5">
          Sản phẩm cần xuất bản không tồn tại hoặc đã bị xóa.
        </p>
        <Button variant="primary" size="sm" onClick={() => router.push('/products')}>
          Quay về danh sách sản phẩm
        </Button>
      </div>
    );
  }

  return <ProductPublishView product={product} />;
}

export default function PublishProductPage() {
  return (
    <Suspense fallback={null}>
      <PublishProductPageContent />
    </Suspense>
  );
}
