'use client';

import React from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { CategorySalesPerformance } from './salesAnalyticsUtils';

interface CategorySalesBreakdownProps {
  categories: CategorySalesPerformance[];
}

export const CategorySalesBreakdown: React.FC<CategorySalesBreakdownProps> = ({
  categories,
}) => {
  const { t, tc, formatCurrency, formatNumber } = useTranslation();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Icons.Layers size={18} className="text-indigo-600 dark:text-indigo-400" />
              {t('analytics.category_perf_title')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('analytics.category_perf_sub')}
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full">
            {categories.length} {t('overview.tab_categories')}
          </span>
        </div>

        {categories.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            {t('analytics.empty_products')}
          </div>
        ) : (
          <div className="space-y-4">
            {categories.slice(0, 6).map((cat) => (
              <div key={cat.id + cat.name} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {tc(cat.name)}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      ({cat.productCount} SKU)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatCurrency(cat.revenue)}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-10 text-right">
                      {cat.sharePercent.toFixed(1)}%
                    </span>
                  </div>
                </div>

                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(cat.sharePercent, cat.revenue > 0 ? 3 : 0)}%`,
                      backgroundColor: cat.color,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {t('analytics.col_sold')}:{' '}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {formatNumber(cat.unitsSold)}
                    </strong>
                  </span>
                  <span>
                    {t('analytics.col_profit')}:{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(cat.grossProfit)} ({cat.marginPercent.toFixed(1)}%)
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
