'use client';

import React from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';

interface ProductPaginationProps {
  totalItems: number;
  pageSize: number;
  setPageSize: (size: number) => void;
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  totalPages: number;
  hasNextPage?: boolean;
  isLoading?: boolean;
  pageSizeOptions?: number[];
}

export const ProductPagination: React.FC<ProductPaginationProps> = ({
  totalItems,
  pageSize,
  setPageSize,
  currentPage,
  setCurrentPage,
  totalPages,
  hasNextPage,
  isLoading = false,
  pageSizeOptions = [5, 10, 25, 50, 100],
}) => {
  const { t } = useTranslation();

  if (totalItems === 0 && currentPage <= 1) {
    if (!isLoading) return null;
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-3.5 sm:px-4 py-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-7 w-24 rounded-lg" />
        </div>
        <div className="flex items-center gap-1.5">
          <Skeleton className="w-8 h-8 rounded-lg" />
          <Skeleton className="w-8 h-8 rounded-lg" />
          <Skeleton className="w-8 h-8 rounded-lg" />
          <Skeleton className="w-8 h-8 rounded-lg" />
        </div>
      </div>
    );
  }

  const canGoPrev = currentPage > 1;
  const canGoNext =
    hasNextPage !== undefined ? hasNextPage : currentPage < totalPages;
  const effectiveTotalPages = Math.max(
    totalPages,
    canGoNext ? currentPage + 1 : currentPage,
    1
  );

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  const getVisiblePages = (): (number | 'ellipsis')[] => {
    if (effectiveTotalPages <= 5) {
      return Array.from({ length: effectiveTotalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis')[] = [];
    if (currentPage <= 3) {
      pages.push(1, 2, 3, 4, 'ellipsis', effectiveTotalPages);
    } else if (currentPage >= effectiveTotalPages - 2) {
      pages.push(
        1,
        'ellipsis',
        effectiveTotalPages - 3,
        effectiveTotalPages - 2,
        effectiveTotalPages - 1,
        effectiveTotalPages
      );
    } else {
      pages.push(
        1,
        'ellipsis',
        currentPage - 1,
        currentPage,
        currentPage + 1,
        'ellipsis',
        effectiveTotalPages
      );
    }
    return pages;
  };

  const visiblePages = getVisiblePages();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-3.5 sm:px-4 py-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
      {/* Left: Range summary & page-size picker */}
      <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
        <span>
          {t('table.showing')}{' '}
          <strong className="text-slate-800 dark:text-slate-100 font-semibold">
            {totalItems > 0 ? `${startItem}–${endItem}` : '0'}
          </strong>{' '}
          {t('table.of_total')}{' '}
          <strong className="text-slate-800 dark:text-slate-100 font-semibold">
            {totalItems}
          </strong>{' '}
          {t('table.products_unit')}
        </span>

        <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>

        <label className="inline-flex items-center gap-1.5">
          <select
            value={pageSize}
            disabled={isLoading}
            aria-label="Số sản phẩm mỗi trang"
            onChange={(e) => {
              setPageSize(Number(e.target.value));
            }}
            className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500 cursor-pointer disabled:opacity-50"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / trang
              </option>
            ))}
          </select>
        </label>

        {isLoading && (
          <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
            <span className="w-3 h-3 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            Đang tải...
          </span>
        )}
      </div>

      {/* Right: Page navigation controls */}
      <div className="flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={() => setCurrentPage(1)}
          disabled={!canGoPrev || isLoading}
          className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-[11px] font-bold"
          title="Trang đầu"
          aria-label="Trang đầu"
        >
          «
        </button>

        <button
          type="button"
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          disabled={!canGoPrev || isLoading}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          title="Trang trước"
          aria-label="Trang trước"
        >
          <Icons.ChevronLeft size={16} />
        </button>

        {/* Mobile current page indicator */}
        <span className="sm:hidden text-xs font-semibold px-2.5 text-slate-700 dark:text-slate-300">
          Trang {currentPage} / {effectiveTotalPages}
        </span>

        {/* Desktop / Tablet page numbers */}
        <div className="hidden sm:flex items-center gap-1">
          {visiblePages.map((page, idx) =>
            page === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="w-6 text-center text-slate-400 select-none"
              >
                ...
              </span>
            ) : (
              <button
                key={page}
                type="button"
                disabled={isLoading}
                onClick={() => setCurrentPage(page)}
                className={`min-w-8 h-8 px-2 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  currentPage === page
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {page}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={() => setCurrentPage((p) => Math.min(effectiveTotalPages, p + 1))}
          disabled={!canGoNext || isLoading}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          title="Trang kế tiếp"
          aria-label="Trang kế tiếp"
        >
          <Icons.ChevronRight size={16} />
        </button>

        <button
          type="button"
          onClick={() => setCurrentPage(effectiveTotalPages)}
          disabled={!canGoNext || isLoading}
          className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-[11px] font-bold"
          title="Trang cuối"
          aria-label="Trang cuối"
        >
          »
        </button>
      </div>
    </div>
  );
};
