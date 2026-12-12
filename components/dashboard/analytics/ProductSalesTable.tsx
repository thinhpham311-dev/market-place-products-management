'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { Badge } from '@/components/ui/Badge';
import { CHANNEL_META, ProductSalesRow } from './salesAnalyticsUtils';

interface ProductSalesTableProps {
  rows: ProductSalesRow[];
  globalSearch?: string;
  canAccessProducts?: boolean;
  compact?: boolean;
  onViewAll?: () => void;
}

type SortKey = 'revenue' | 'soldUnits' | 'grossProfit' | 'marginPercent' | 'stock';

export const ProductSalesTable: React.FC<ProductSalesTableProps> = ({
  rows,
  globalSearch = '',
  canAccessProducts = true,
  compact = false,
  onViewAll,
}) => {
  const router = useRouter();
  const { t, tp, tc, formatCurrency, formatNumber } = useTranslation();

  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('revenue');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);

  const pageSize = compact ? 6 : 10;

  const categories = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.product.category) set.add(r.product.category);
    });
    return Array.from(set);
  }, [rows]);

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  const filteredAndSorted = useMemo(() => {
    const filtered = rows.filter((r) => {
      if (selectedCategory !== 'all' && r.product.category !== selectedCategory) {
        return false;
      }
      if (effectiveSearch) {
        const hay = `${r.product.name} ${r.product.sku} ${r.product.brand} ${r.product.category}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      return sortDir === 'desc' ? valB - valA : valA - valB;
    });
  }, [rows, selectedCategory, effectiveSearch, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredAndSorted.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  const renderSortIcon = (key: SortKey) => (
    <Icons.ArrowUpDown
      size={12}
      className={`inline ml-1 transition-opacity ${
        sortKey === key ? 'opacity-100 text-indigo-600 dark:text-indigo-400' : 'opacity-40'
      }`}
    />
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Header & Filters */}
      <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Icons.Package size={18} className="text-indigo-600 dark:text-indigo-400" />
            {t('analytics.top_products_title')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t('analytics.top_products_sub')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!compact && (
            <>
              <div className="relative flex-1 sm:flex-none sm:w-56">
                <Icons.Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => {
                    setLocalSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('analytics.search_placeholder')}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-100/80 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setPage(1);
                }}
                className="text-xs bg-slate-100/80 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl px-3 py-1.5 text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
              >
                <option value="all">{t('products.all_categories')}</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {tc(cat)}
                  </option>
                ))}
              </select>
            </>
          )}

          {compact && onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              {t('see_more')} ({rows.length})
              <Icons.ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4">#</th>
              <th className="py-3 px-4">{t('analytics.col_product')}</th>
              <th className="py-3 px-4">{t('analytics.col_channels')}</th>
              <th
                className="py-3 px-4 text-right cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                onClick={() => handleSort('soldUnits')}
              >
                {t('analytics.col_sold')}
                {renderSortIcon('soldUnits')}
              </th>
              <th
                className="py-3 px-4 text-right cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                onClick={() => handleSort('revenue')}
              >
                {t('analytics.col_revenue')}
                {renderSortIcon('revenue')}
              </th>
              {!compact && (
                <th className="py-3 px-4 text-right">{t('analytics.col_cost')}</th>
              )}
              <th
                className="py-3 px-4 text-right cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                onClick={() => handleSort('grossProfit')}
              >
                {t('analytics.col_profit')}
                {renderSortIcon('grossProfit')}
              </th>
              <th
                className="py-3 px-4 text-right cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                onClick={() => handleSort('marginPercent')}
              >
                {t('analytics.col_margin')}
                {renderSortIcon('marginPercent')}
              </th>
              <th
                className="py-3 px-4 text-right cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                onClick={() => handleSort('stock')}
              >
                {t('analytics.col_stock_days')}
                {renderSortIcon('stock')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={compact ? 8 : 9}
                  className="py-12 px-4 text-center text-slate-400"
                >
                  {t('analytics.empty_products')}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, index) => {
                const rank = (safePage - 1) * pageSize + index + 1;
                const isDemoProduct = row.product.id.startsWith('demo-');
                const canClick = canAccessProducts && !isDemoProduct;

                return (
                  <tr
                    key={row.product.id}
                    onClick={() => canClick && router.push(`/products/${row.product.id}`)}
                    className={`transition-colors ${
                      canClick
                        ? 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40 cursor-pointer'
                        : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold ${
                          rank === 1
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : rank === 2
                            ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            : rank === 3
                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {rank}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <img
                          src={row.product.thumbnail}
                          alt={tp(row.product.name)}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[230px]">
                            {tp(row.product.name)}
                          </p>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                            <span className="font-mono">{row.product.sku}</span>
                            <span>•</span>
                            <span className="truncate max-w-[120px]">
                              {tc(row.product.category)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 flex-wrap max-w-[160px]">
                        {row.channels.map((ch) => (
                          <span
                            key={ch}
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${CHANNEL_META[ch].badgeClass}`}
                          >
                            {CHANNEL_META[ch].name.split(' ')[0]}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-800 dark:text-slate-200">
                      {formatNumber(row.soldUnits)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                      {formatCurrency(row.revenue)}
                    </td>
                    {!compact && (
                      <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400">
                        {formatCurrency(row.cost)}
                      </td>
                    )}
                    <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(row.grossProfit)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Badge
                        variant={
                          row.marginPercent >= 35
                            ? 'success'
                            : row.marginPercent >= 20
                            ? 'info'
                            : 'warning'
                        }
                      >
                        {row.marginPercent.toFixed(1)}%
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {row.riskLevel === 'out' ? (
                        <Badge variant="danger">{t('analytics.out_of_stock_now')}</Badge>
                      ) : row.daysUntilStockout !== null && row.daysUntilStockout <= 7 ? (
                        <Badge variant="danger">
                          ~{row.daysUntilStockout} {t('analytics.days_left')} ({row.stock})
                        </Badge>
                      ) : row.daysUntilStockout !== null && row.daysUntilStockout <= 21 ? (
                        <Badge variant="warning">
                          ~{row.daysUntilStockout} {t('analytics.days_left')} ({row.stock})
                        </Badge>
                      ) : (
                        <Badge variant="success">
                          {t('analytics.safe_stock')} ({row.stock})
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination (Full Mode Only) */}
      {!compact && totalPages > 1 && (
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            {t('table.showing')}{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filteredAndSorted.length)}
            </strong>{' '}
            {t('table.of_total')}{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {filteredAndSorted.length}
            </strong>{' '}
            {t('table.products_unit')}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <Icons.ChevronLeft size={15} />
            </button>
            <span className="px-2 font-semibold text-slate-700 dark:text-slate-200">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <Icons.ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
