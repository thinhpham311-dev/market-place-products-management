'use client';

import React, { useState } from 'react';
import { Product } from '@/types/product';
import { isProductPublished } from '@/services/ProductService';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useDragReorder } from '@/hooks/useDragReorder';
import { Icons } from '@/components/ui/Icons';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { getProductImageCandidates, ProductThumbnail } from './ProductThumbnail';

interface ProductGridViewProps {
  products: Product[];
  selectedIds: string[];
  publishingIds?: Record<string, boolean>;
  unpublishingIds?: Record<string, boolean>;
  onToggleSelect: (id: string) => void;
  onSelectProduct: (product: Product) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onOpenPublishModal: (product: Product) => void;
  onUnpublishProduct?: (product: Product) => void;
  onReorder?: (sourceId: string, targetId: string) => void;
}

export const ProductGridView: React.FC<ProductGridViewProps> = ({
  products,
  selectedIds,
  publishingIds = {},
  unpublishingIds = {},
  onToggleSelect,
  onSelectProduct,
  onEditProduct,
  onDeleteProduct,
  onOpenPublishModal,
  onUnpublishProduct,
  onReorder,
}) => {
  const { t, tp, tc, formatCurrency, formatNumber } = useTranslation();
  const {
    draggedId,
    dragOverId,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
  } = useDragReorder(onReorder);
  const [activeImageById, setActiveImageById] = useState<Record<string, number>>({});

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
      {products.map((p, index) => {
        const isSelected = selectedIds.includes(p.id);
        const isLowStock = p.stock <= p.lowStockThreshold && p.stock > 0;
        const isOutOfStock = p.stock === 0;
        const isDraft = p.status === 'draft';
        const isPublished = isProductPublished(p);
        const translatedName = tp(p.name);
        const isDraggingThis = draggedId === p.id;
        const isOverThis = dragOverId === p.id && draggedId !== p.id;
        const imageCandidates = getProductImageCandidates(p.thumbnail, p.images);
        const activeImgIdx = activeImageById[p.id] ?? 0;

        return (
          <div
            key={p.id}
            onDragOver={(e) => handleDragOver(e, p.id)}
            onDragLeave={() => handleDragLeave(p.id)}
            onDrop={(e) => handleDrop(e, p.id)}
            className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col justify-between group shadow-sm hover:shadow-md ${
              isDraggingThis
                ? 'opacity-30 border-dashed border-indigo-400 bg-indigo-50/20'
                : isOverThis
                  ? 'border-indigo-600 ring-2 ring-indigo-500/40 scale-[1.02]'
                  : isSelected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            {/* Image & Badges */}
            <div
              onClick={() => onSelectProduct(p)}
              className="relative aspect-[4/3] sm:aspect-square bg-slate-100 dark:bg-slate-800 overflow-hidden cursor-pointer"
            >
              <ProductThumbnail
                thumbnail={p.thumbnail}
                images={p.images}
                alt={translatedName}
                activeIndex={activeImgIdx}
                showCountBadge={imageCandidates.length > 1}
                iconSize={28}
                className="w-full h-full"
                imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />

              {/* Multi-image dots switcher */}
              {imageCandidates.length > 1 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-slate-900/60 backdrop-blur-xs"
                >
                  {imageCandidates.slice(0, 5).map((_, imgIdx) => (
                    <button
                      key={imgIdx}
                      type="button"
                      onClick={() =>
                        setActiveImageById((prev) => ({ ...prev, [p.id]: imgIdx }))
                      }
                      aria-label={`Xem ảnh ${imgIdx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        activeImgIdx === imgIdx
                          ? 'w-4 bg-white'
                          : 'w-1.5 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* Checkbox & Drag Priority Badge */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5"
              >
                <Checkbox
                  size="sm"
                  checked={isSelected}
                  onChange={() => onToggleSelect(p.id)}
                  aria-label={`Chọn ${translatedName}`}
                  boxClassName="shadow-sm bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs"
                />
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, p.id)}
                  onDragEnd={handleDragEnd}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm border border-slate-200/80 dark:border-slate-700/80 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-xs cursor-grab active:cursor-grabbing select-none"
                  title="Kéo thả để sắp xếp thứ tự ưu tiên"
                >
                  <Icons.GripVertical size={12} className="shrink-0" />
                  <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200">
                    #{p.priority ?? index + 1}
                  </span>
                </div>
              </div>

              {/* Status Badge */}
              <div className="absolute top-2.5 right-2.5 z-10">
                <StatusBadge status={p.status} />
              </div>

              {/* Discount pill */}
              {p.originalPrice && p.originalPrice > p.price && (
                <div className="absolute bottom-2.5 left-2.5 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                  -{Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)}%
                </div>
              )}

              {/* Publish hover button for draft */}
              {isDraft && (
                <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity p-4">
                  <Button
                    size="sm"
                    variant="primary"
                    isLoading={Boolean(publishingIds[p.id])}
                    disabled={Boolean(publishingIds[p.id])}
                    className="bg-emerald-600 hover:bg-emerald-700 text-xs w-full shadow-lg cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenPublishModal(p);
                    }}
                    leftIcon={<Icons.Rocket size={14} />}
                  >
                    {t('table.publish_now')}
                  </Button>
                </div>
              )}
            </div>

            {/* Card Content */}
            <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span className="font-mono text-indigo-600 dark:text-indigo-400 font-semibold truncate max-w-[120px]">
                    {p.sku}
                  </span>
                  <span className="truncate max-w-[100px]">{tc(p.category)}</span>
                </div>

                <h4
                  onClick={() => onSelectProduct(p)}
                  className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  title={translatedName}
                >
                  {translatedName}
                </h4>

                {/* Pricing */}
                <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatCurrency(p.price)}
                  </span>
                  {p.originalPrice && p.originalPrice > p.price && (
                    <span className="text-xs text-slate-400 line-through">
                      {formatCurrency(p.originalPrice)}
                    </span>
                  )}
                </div>

                {/* Stock level progress */}
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">{t('table.col_stock')}</span>
                    <span
                      className={`font-semibold ${
                        isOutOfStock
                          ? 'text-rose-600 dark:text-rose-400'
                          : isLowStock
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {p.stock} {t('table.stock_unit')}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isOutOfStock
                          ? 'bg-rose-500'
                          : isLowStock
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min((p.stock / 100) * 100, 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Actions footer */}
              <div className="mt-3.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[11px] text-slate-500 shrink-0">
                  {t('table.col_sold')}: <strong className="text-slate-800 dark:text-slate-200">{formatNumber(p.soldCount)}</strong>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {isPublished ? (
                    onUnpublishProduct && (
                      <button
                        type="button"
                        onClick={() => onUnpublishProduct(p)}
                        disabled={Boolean(unpublishingIds[p.id] || publishingIds[p.id])}
                        className="p-1.5 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        title={t('table.unpublish_tooltip')}
                      >
                        {unpublishingIds[p.id] ? (
                          <span className="block w-3.5 h-3.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Icons.EyeOff size={14} />
                        )}
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPublishModal(p);
                      }}
                      disabled={Boolean(publishingIds[p.id] || unpublishingIds[p.id])}
                      className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      title={t('table.publish_tooltip')}
                    >
                      {publishingIds[p.id] ? (
                        <span className="block w-3.5 h-3.5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Icons.Rocket size={14} />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectProduct(p)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title={t('table.view_detail')}
                  >
                    <Icons.Eye size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditProduct(p)}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                    title={t('table.edit_product')}
                  >
                    <Icons.Edit2 size={14} />
                  </button>
                  {!isPublished && (
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(p.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title={t('table.delete_product')}
                    >
                      <Icons.Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
