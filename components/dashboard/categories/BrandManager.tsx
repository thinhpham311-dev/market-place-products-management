'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ProductBrand, Product } from '@/types/product';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  addBrand,
  updateBrand,
  deleteBrand,
  toggleBrandStatus,
  setBrands,
  reorderBrands,
} from '@/store/slices/brandsSlice';
import {
  apiGetBrandAllList,
  extractBrandArray,
  mapRawBrandList,
} from '@/services/BrandService';
import { showToast } from '@/store/slices/uiSlice';
import { slugify } from '@/lib/utils/extract';
import { useDragReorder } from '@/hooks/useDragReorder';
import { Icons } from '@/components/ui/Icons';
import { Button } from '@/components/ui/Button';
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal';
import { Skeleton } from '@/components/ui/Skeleton';
import { canManageCategoryAndBrand } from '@/lib/auth/permissions';
import { BrandCard } from './BrandCard';
import { BrandFormData, BrandFormModal } from './BrandFormModal';

interface BrandManagerProps {
  products: Product[];
}

const INITIAL_FORM: BrandFormData = {
  name: '',
  slug: '',
  description: '',
  logo: '',
  brand_active: true,
};

export const BrandManager: React.FC<BrandManagerProps> = ({ products }) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const brands = useAppSelector((s) => s.brands?.items || []);
  const canManage = canManageCategoryAndBrand(user);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<ProductBrand | null>(null);
  const [formData, setFormData] = useState<BrandFormData>(INITIAL_FORM);
  const [pendingDeleteBrand, setPendingDeleteBrand] = useState<ProductBrand | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [loadedTick, setLoadedTick] = useState<number>(-1);

  const isLoading = loadedTick !== refreshTick;

  const fetchBrands = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const handleReorder = useCallback(
    (sourceId: string, targetId: string) => {
      dispatch(reorderBrands({ sourceId, targetId }));
      dispatch(showToast('Đã cập nhật thứ tự ưu tiên thương hiệu!'));
    },
    [dispatch]
  );

  const {
    draggedId,
    dragOverId,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
  } = useDragReorder(handleReorder);

  useEffect(() => {
    let cancelled = false;
    const currentTick = refreshTick;
    apiGetBrandAllList()
      .then((res) => {
        if (cancelled) return;
        const rawList = extractBrandArray(res.data);
        if (Array.isArray(rawList)) {
          dispatch(setBrands(mapRawBrandList(rawList)));
        }
      })
      .catch(() => {
        // Keep existing state or fallback
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedTick(currentTick);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, refreshTick]);

  const brandProductCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of brands) {
      const bNameLower = b.name.toLowerCase();
      const bSlugLower = b.slug.toLowerCase();
      counts[b.id] = products.filter((p) => {
        const prodBrand = (p.brand || p.product_brand || '').toLowerCase();
        return (
          prodBrand === bNameLower ||
          prodBrand === bSlugLower ||
          prodBrand === b.id.toLowerCase()
        );
      }).length;
    }
    return counts;
  }, [brands, products]);

  const activeBrands = useMemo(
    () => brands.filter((b) => b.brand_active !== false),
    [brands]
  );
  const inactiveBrands = useMemo(
    () => brands.filter((b) => b.brand_active === false),
    [brands]
  );

  const filteredBrands = useMemo(() => {
    return brands.filter((b) => {
      if (activeFilter === 'active' && b.brand_active === false) return false;
      if (activeFilter === 'inactive' && b.brand_active !== false) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        Boolean(b.description && b.description.toLowerCase().includes(q))
      );
    });
  }, [brands, activeFilter, searchQuery]);

  if (!canManage) {
    return null;
  }

  const handleOpenCreate = () => {
    setEditingBrand(null);
    setFormData(INITIAL_FORM);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (brand: ProductBrand) => {
    setEditingBrand(brand);
    setFormData({
      name: brand.name,
      slug: brand.slug,
      description: brand.description || '',
      logo: brand.logo || '',
      brand_active: brand.brand_active !== false,
    });
    setIsModalOpen(true);
  };

  const handleSaveBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    const resolvedSlug = formData.slug.trim() || slugify(formData.name);

    if (editingBrand) {
      dispatch(
        updateBrand({
          ...editingBrand,
          name: formData.name.trim(),
          slug: resolvedSlug,
          description: formData.description.trim(),
          logo: formData.logo.trim(),
          brand_active: formData.brand_active,
        })
      );
      dispatch(showToast(`Đã cập nhật thương hiệu "${formData.name.trim()}" thành công.`));
    } else {
      dispatch(
        addBrand({
          name: formData.name.trim(),
          slug: resolvedSlug,
          description: formData.description.trim(),
          logo: formData.logo.trim(),
          brand_active: formData.brand_active,
          productCount: 0,
        })
      );
      dispatch(showToast(`Đã thêm thương hiệu "${formData.name.trim()}" mới thành công.`));
    }

    setIsModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!pendingDeleteBrand) return;
    dispatch(deleteBrand(pendingDeleteBrand.id));
    dispatch(showToast(`Đã xóa thương hiệu "${pendingDeleteBrand.name}".`));
    setPendingDeleteBrand(null);
  };

  const handleToggleStatus = (b: ProductBrand) => {
    const nextStatus = b.brand_active === false;
    dispatch(toggleBrandStatus({ id: b.id, brand_active: nextStatus }));
    dispatch(
      showToast(
        `Đã chuyển trạng thái thương hiệu "${b.name}" sang ${
          nextStatus ? 'Active' : 'Inactive'
        }.`
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Quản lý thương hiệu (Brands)
            </h3>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/60">
              {brands.length} tổng • {activeBrands.length} Active
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Quản lý tên, mã định danh, mô tả và kích hoạt các thương hiệu kinh doanh trong hệ thống.
          </p>

          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                activeFilter === 'all'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              Tất cả ({brands.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('active')}
              className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilter === 'active'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:border-emerald-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  activeFilter === 'active' ? 'bg-white' : 'bg-emerald-500'
                }`}
              />
              Active ({activeBrands.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('inactive')}
              className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilter === 'inactive'
                  ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                  : 'bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:border-amber-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  activeFilter === 'inactive' ? 'bg-white' : 'bg-amber-500'
                }`}
              />
              Inactive ({inactiveBrands.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Icons.Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm thương hiệu..."
              className="w-full text-xs pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={fetchBrands}
            disabled={isLoading}
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            title="Làm mới danh sách từ API /v1/api/brand/all/list"
          >
            <Icons.RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">{isLoading ? 'Đang tải...' : 'Làm mới'}</span>
          </button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenCreate}
            leftIcon={<Icons.Plus size={16} />}
            className="shrink-0"
          >
            Thêm thương hiệu
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Đang tải danh sách thương hiệu"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between space-y-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <Skeleton className="w-10 h-6 rounded-lg shrink-0" />
                  <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
                  <div className="space-y-2 flex-1 min-w-0">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <Skeleton className="w-9 h-5 rounded-full shrink-0" />
              </div>
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <Skeleton className="h-5 w-20 rounded-full" />
                <div className="flex items-center gap-1.5">
                  <Skeleton className="w-7 h-7 rounded-lg" />
                  <Skeleton className="w-7 h-7 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
          <span className="sr-only">Đang tải danh sách thương hiệu...</span>
        </div>
      ) : filteredBrands.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
            <Icons.Package size={24} />
          </div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            {searchQuery ? 'Không tìm thấy thương hiệu phù hợp' : 'Chưa có thương hiệu nào'}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            {searchQuery
              ? 'Hãy thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc.'
              : 'Hãy thêm thương hiệu đầu tiên để quản lý và gán cho sản phẩm.'}
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenCreate}
            leftIcon={<Icons.Plus size={15} />}
          >
            Tạo thương hiệu mới
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBrands.map((b, index) => (
            <BrandCard
              key={b.id}
              brand={b}
              index={index}
              productCount={brandProductCounts[b.id] ?? (b.productCount || 0)}
              isDragging={draggedId === b.id}
              isDragOver={dragOverId === b.id && draggedId !== b.id}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
              onToggleStatus={handleToggleStatus}
              onEdit={handleOpenEdit}
              onDelete={setPendingDeleteBrand}
            />
          ))}
        </div>
      )}

      <BrandFormModal
        isOpen={isModalOpen}
        isEditing={Boolean(editingBrand)}
        formData={formData}
        onChange={setFormData}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSaveBrand}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(pendingDeleteBrand)}
        title="Xác nhận xóa thương hiệu"
        message="Bạn có chắc chắn muốn xóa thương hiệu này khỏi hệ thống? Các sản phẩm đã gán thương hiệu này vẫn sẽ giữ lại tên nhưng sẽ mất liên kết phân loại."
        itemName={pendingDeleteBrand?.name || ''}
        itemSubtitle={pendingDeleteBrand ? `/${pendingDeleteBrand.slug}` : ''}
        itemMeta={`Đang liên kết với ${
          pendingDeleteBrand ? brandProductCounts[pendingDeleteBrand.id] ?? 0 : 0
        } sản phẩm`}
        onClose={() => setPendingDeleteBrand(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
