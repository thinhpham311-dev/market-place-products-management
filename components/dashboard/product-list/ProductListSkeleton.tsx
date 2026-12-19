'use client';

import React from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';

interface ProductListSkeletonProps {
  viewMode?: 'table' | 'grid';
  count?: number;
}

const NAME_WIDTHS = ['w-44', 'w-36', 'w-52', 'w-40', 'w-48', 'w-32'];
const SKU_WIDTHS = ['w-24', 'w-20', 'w-28', 'w-24', 'w-16', 'w-20'];

export const ProductListSkeleton: React.FC<ProductListSkeletonProps> = ({
  viewMode = 'table',
  count = 8,
}) => {
  const { t } = useTranslation();
  const safeCount = Math.min(Math.max(count, 3), 12);
  const items = Array.from({ length: safeCount });

  if (viewMode === 'grid') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Đang tải danh sách sản phẩm"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4"
      >
        {items.map((_, idx) => (
          <div
            key={idx}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-sm"
          >
            {/* Image Placeholder */}
            <div className="relative aspect-[4/3] sm:aspect-square bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
              <Skeleton className="w-full h-full rounded-none" />
              <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                <Skeleton className="w-4 h-4 rounded bg-white/80 dark:bg-slate-700" />
                <Skeleton className="w-10 h-5 rounded-lg bg-white/80 dark:bg-slate-700" />
              </div>
              <div className="absolute top-2.5 right-2.5">
                <Skeleton className="w-16 h-5 rounded-full bg-white/80 dark:bg-slate-700" />
              </div>
            </div>

            {/* Card Content */}
            <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-16" />
                </div>

                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>

                <div className="flex items-baseline gap-2 pt-0.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>

                {/* Stock bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-2.5 w-12" />
                    <Skeleton className="h-2.5 w-14" />
                  </div>
                  <Skeleton className="h-1.5 w-full rounded-full" />
                </div>
              </div>

              {/* Footer */}
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <Skeleton className="h-3 w-16" />
                <div className="flex items-center gap-1">
                  <Skeleton className="w-7 h-7 rounded-lg" />
                  <Skeleton className="w-7 h-7 rounded-lg" />
                  <Skeleton className="w-7 h-7 rounded-lg" />
                </div>
              </div>
            </div>
          </div>
        ))}
        <span className="sr-only">Đang tải danh sách sản phẩm...</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang tải danh sách sản phẩm"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden"
    >
      {/* Mobile / Tablet Responsive Card Skeleton (< md) */}
      <div className="md:hidden">
        <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="w-4 h-4 rounded" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="h-3 w-16" />
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((_, idx) => (
            <div key={idx} className="p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Skeleton className="w-4 h-4 rounded" />
                  <Skeleton className="w-10 h-5 rounded-lg" />
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="w-7 h-4 rounded-full" />
                  <Skeleton className="w-16 h-5 rounded-full" />
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Skeleton className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-4/5" />
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                  <div className="flex items-center gap-2 pt-0.5">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-14" />
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-3 w-20" />
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-2">
                <Skeleton className="h-7 w-24 rounded-lg" />
                <div className="flex items-center gap-1">
                  <Skeleton className="w-7 h-7 rounded-lg" />
                  <Skeleton className="w-7 h-7 rounded-lg" />
                  <Skeleton className="w-7 h-7 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Desktop Full Table Skeleton (>= md) */}
      <div className="hidden md:block overflow-x-auto custom-scrollbar">
        <table className="w-full min-w-[800px] text-left text-sm text-slate-600 dark:text-slate-300">
          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-sm text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
            <tr>
              <th className="p-4 w-10">
                <Skeleton className="w-4 h-4 rounded" />
              </th>
              <th className="py-3.5 px-3 w-16 text-center font-semibold text-slate-500 dark:text-slate-400">
                <span className="flex items-center justify-center gap-1">
                  <Icons.ArrowUpDown size={12} className="text-slate-400" />
                  <span>{t('table.col_priority') || 'Ưu tiên'}</span>
                </span>
              </th>
              <th className="py-3.5 px-4 font-semibold">{t('table.col_product')}</th>
              <th className="py-3.5 px-4 font-semibold">{t('table.col_price')}</th>
              <th className="py-3.5 px-4 font-semibold">{t('table.col_stock')}</th>
              <th className="py-3.5 px-4 font-semibold">{t('table.col_status_channels')}</th>
              <th className="py-3.5 px-4 font-semibold">{t('table.col_sold')}</th>
              <th className="py-3.5 px-4 font-semibold text-right sticky right-0 z-10 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-sm border-l border-slate-200/60 dark:border-slate-700/60">
                {t('table.col_actions')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((_, idx) => {
              const nameWidth = NAME_WIDTHS[idx % NAME_WIDTHS.length];
              const skuWidth = SKU_WIDTHS[idx % SKU_WIDTHS.length];

              return (
                <tr key={idx}>
                  {/* Checkbox */}
                  <td className="p-4">
                    <Skeleton className="w-4 h-4 rounded" />
                  </td>

                  {/* Priority badge */}
                  <td className="py-3 px-3 text-center">
                    <div className="inline-flex justify-center">
                      <Skeleton className="w-11 h-6 rounded-lg" />
                    </div>
                  </td>

                  {/* Product Thumbnail & Info */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-14 h-14 rounded-xl shrink-0" />
                      <div className="space-y-2 min-w-0">
                        <Skeleton className={`h-3.5 ${nameWidth}`} />
                        <div className="flex items-center gap-2">
                          <Skeleton className={`h-3 ${skuWidth}`} />
                          <Skeleton className="h-3 w-14" />
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Price */}
                  <td className="py-3 px-4">
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-20" />
                      {idx % 2 === 0 && <Skeleton className="h-2.5 w-14" />}
                    </div>
                  </td>

                  {/* Stock */}
                  <td className="py-3 px-4">
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </td>

                  {/* Status & Channels */}
                  <td className="py-3 px-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Skeleton className="w-8 h-4.5 rounded-full" />
                        <Skeleton className="h-5 w-20 rounded-full" />
                      </div>
                      <div className="flex items-center gap-1">
                        <Skeleton className="h-3.5 w-10 rounded" />
                        <Skeleton className="h-3.5 w-12 rounded" />
                      </div>
                    </div>
                  </td>

                  {/* Sold count */}
                  <td className="py-3 px-4">
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-10" />
                      <Skeleton className="h-3 w-14" />
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-3 px-4 text-right sticky right-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-l border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center justify-end gap-1.5">
                      <Skeleton className="h-7 w-20 rounded-lg" />
                      <Skeleton className="w-7 h-7 rounded-lg" />
                      <Skeleton className="w-7 h-7 rounded-lg" />
                      <Skeleton className="w-7 h-7 rounded-lg" />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <span className="sr-only">Đang tải danh sách sản phẩm...</span>
    </div>
  );
};

export const ProductsPageFallbackSkeleton: React.FC = () => {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-36 rounded-xl" />
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-xl" />
            <Skeleton className="h-8 w-24 rounded-xl" />
            <Skeleton className="h-8 w-20 rounded-xl" />
            <Skeleton className="h-8 w-24 rounded-xl" />
          </div>
          <Skeleton className="h-8 w-16 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-10 rounded-xl" />
        </div>
      </div>

      <ProductListSkeleton viewMode="table" count={8} />
    </div>
  );
};
