'use client';

import React from 'react';
import { Product } from '@/types/product';
import { isProductPublished } from '@/services/ProductService';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { ProductThumbnail } from './ProductThumbnail';

export interface ProductTableSharedProps {
  products: Product[];
  selectedIds: string[];
  isAllSelected: boolean;
  isIndeterminate: boolean;
  publishingIds: Record<string, boolean>;
  unpublishingIds: Record<string, boolean>;
  editingStockId: string | null;
  inlineStockVal: number;
  onStartEditStock: (id: string, stock: number) => void;
  onChangeInlineStock: (val: number) => void;
  onSaveStock: (id: string) => void;
  onCancelEditStock: () => void;
  onSelectAll: (checked: boolean) => void;
  onToggleSelect: (id: string) => void;
  onSelectProduct: (product: Product) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onDuplicateProduct: (product: Product) => void;
  onToggleStatus: (id: string) => void;
  onOpenPublishModal: (product: Product) => void;
  onUnpublishProduct?: (product: Product) => void;
}

export const ProductTableMobileList: React.FC<ProductTableSharedProps> = ({
  products,
  selectedIds,
  isAllSelected,
  isIndeterminate,
  publishingIds,
  unpublishingIds,
  editingStockId,
  inlineStockVal,
  onStartEditStock,
  onChangeInlineStock,
  onSaveStock,
  onCancelEditStock,
  onSelectAll,
  onToggleSelect,
  onSelectProduct,
  onEditProduct,
  onDeleteProduct,
  onDuplicateProduct,
  onToggleStatus,
  onOpenPublishModal,
  onUnpublishProduct,
}) => {
  const { t, tp, tc, formatCurrency, formatNumber } = useTranslation();

  return (
    <div className="md:hidden">
      <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs">
        <Checkbox
          size="sm"
          checked={isAllSelected}
          indeterminate={isIndeterminate}
          onChange={(e) => onSelectAll(e.target.checked)}
          label={`Chọn tất cả (${products.length})`}
          labelClassName="[&_span]:text-xs [&_span]:font-medium [&_span]:text-slate-700 dark:[&_span]:text-slate-300"
        />
        {selectedIds.length > 0 && (
          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            Đã chọn {selectedIds.length}
          </span>
        )}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {products.map((p, index) => {
          const isSelected = selectedIds.includes(p.id);
          const isLowStock = p.stock <= p.lowStockThreshold && p.stock > 0;
          const isOutOfStock = p.stock === 0;
          const isPublished = isProductPublished(p);
          const translatedName = tp(p.name);

          return (
            <div
              key={p.id}
              className={`p-3.5 sm:p-4 transition-all ${
                isSelected
                  ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                  : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <Checkbox
                    size="sm"
                    checked={isSelected}
                    onChange={() => onToggleSelect(p.id)}
                    aria-label={`Chọn ${translatedName}`}
                  />
                  <div
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-slate-500"
                    title="Thứ tự ưu tiên"
                  >
                    <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                      #{p.priority ?? index + 1}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleStatus(p.id)}
                    disabled={Boolean(publishingIds[p.id] || unpublishingIds[p.id])}
                    className={`w-7 h-4 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                      p.status === 'active' ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    } disabled:opacity-50`}
                    title={
                      p.status === 'active'
                        ? t('table.unpublish_tooltip')
                        : t('table.toggle_activate')
                    }
                  >
                    <div
                      className={`bg-white w-3 h-3 rounded-full shadow-md transform transition-transform ${
                        p.status === 'active' ? 'translate-x-3' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <StatusBadge status={p.status} />
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div
                  onClick={() => onSelectProduct(p)}
                  className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer group"
                >
                  <ProductThumbnail
                    thumbnail={p.thumbnail}
                    images={p.images}
                    alt={translatedName}
                    showCountBadge
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <h4
                    onClick={() => onSelectProduct(p)}
                    className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                    title={translatedName}
                  >
                    {translatedName}
                  </h4>

                  <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400 flex-wrap">
                    <span className="font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                      {p.sku}
                    </span>
                    {p.brand && (
                      <>
                        <span>•</span>
                        <span className="truncate max-w-[120px]">{p.brand}</span>
                      </>
                    )}
                    {p.category && (
                      <>
                        <span>•</span>
                        <span className="truncate max-w-[100px]">{tc(p.category)}</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-baseline gap-2 mt-1.5 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(p.price)}
                    </span>
                    {p.originalPrice && p.originalPrice > p.price && (
                      <>
                        <span className="text-[10px] text-slate-400 line-through">
                          {formatCurrency(p.originalPrice)}
                        </span>
                        <span className="text-[10px] font-bold text-rose-500">
                          -{Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)}%
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Kho:</span>
                  {editingStockId === p.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        value={inlineStockVal}
                        onChange={(e) => onChangeInlineStock(parseInt(e.target.value, 10) || 0)}
                        className="w-14 px-1.5 py-0.5 text-xs rounded-lg border border-indigo-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => onSaveStock(p.id)}
                        className="p-1 rounded bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                        title={t('table.save')}
                      >
                        <Icons.Check size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={onCancelEditStock}
                        className="p-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                        title={t('table.cancel')}
                      >
                        <Icons.X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isOutOfStock
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                            : isLowStock
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                        }`}
                      >
                        {p.stock} {t('table.stock_unit')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onStartEditStock(p.id, p.stock)}
                        className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        title={t('table.quick_edit_stock')}
                      >
                        <Icons.Edit2 size={11} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {t('table.col_sold')}:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {formatNumber(p.soldCount)}
                    </strong>
                  </span>
                  {p.rating > 0 && (
                    <span className="text-amber-500 font-medium">★ {p.rating}</span>
                  )}
                </div>

                {p.channels && p.channels.length > 0 && (
                  <div className="flex items-center gap-1 w-full sm:w-auto">
                    <span className="text-[10px] text-slate-400">Kênh:</span>
                    {p.channels.map((ch) => (
                      <span
                        key={ch}
                        className="text-[9px] uppercase font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      >
                        {ch === 'website' ? 'Web' : ch}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 pt-2.5 flex items-center justify-between gap-1.5 border-t border-slate-100 dark:border-slate-800/60">
                <div className="flex items-center gap-1.5">
                  {!isPublished ? (
                    <Button
                      size="sm"
                      variant="primary"
                      isLoading={Boolean(publishingIds[p.id])}
                      disabled={Boolean(publishingIds[p.id] || unpublishingIds[p.id])}
                      className="text-xs h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 shadow-none border-transparent"
                      onClick={() => onOpenPublishModal(p)}
                      leftIcon={<Icons.Rocket size={12} />}
                    >
                      {t('table.publish')}
                    </Button>
                  ) : (
                    onUnpublishProduct && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={Boolean(unpublishingIds[p.id])}
                        disabled={Boolean(unpublishingIds[p.id] || publishingIds[p.id])}
                        className="text-xs h-7 px-2.5 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                        onClick={() => onUnpublishProduct(p)}
                        leftIcon={<Icons.EyeOff size={12} />}
                      >
                        {t('table.unpublish')}
                      </Button>
                    )
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(p)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    title={t('table.view_detail')}
                  >
                    <Icons.Eye size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditProduct(p)}
                    className="p-1.5 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
                    title={t('table.edit_product')}
                  >
                    <Icons.Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateProduct(p)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    title={t('table.duplicate_product')}
                  >
                    <Icons.Copy size={14} />
                  </button>
                  {!isPublished && (
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(p.id)}
                      className="p-1.5 text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
                      title={t('table.delete_product')}
                    >
                      <Icons.Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
