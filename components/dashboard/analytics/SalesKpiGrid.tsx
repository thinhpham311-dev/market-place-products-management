'use client';

import React from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { SalesSummaryMetrics } from './salesAnalyticsUtils';

interface SalesKpiGridProps {
  summary: SalesSummaryMetrics;
}

export const SalesKpiGrid: React.FC<SalesKpiGridProps> = ({ summary }) => {
  const { t, formatCurrency, formatNumber } = useTranslation();

  const renderGrowth = (value: number) => {
    const isPositive = value >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded-md ${
          isPositive
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
        }`}
      >
        {isPositive ? <Icons.TrendingUp size={13} /> : <Icons.TrendingDown size={13} />}
        {isPositive ? '+' : ''}
        {value.toFixed(1)}%
      </span>
    );
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
      {/* Card 1: Total Revenue */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-indigo-500/40 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            {t('analytics.kpi_revenue')}
          </span>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Icons.DollarSign size={20} />
          </div>
        </div>
        <div className="mt-3">
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {formatCurrency(summary.totalRevenue)}
          </h3>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            {renderGrowth(summary.revenueGrowth)}
            <span className="text-[11px] text-slate-400">
              {t('analytics.vs_prev_period')}
            </span>
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{t('analytics.legend_prev')}:</span>
          <strong className="text-slate-700 dark:text-slate-200 font-semibold">
            {formatCurrency(summary.prevRevenue)}
          </strong>
        </div>
      </div>

      {/* Card 2: Gross Profit */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-emerald-500/40 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            {t('analytics.kpi_gross_profit')}
          </span>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Icons.TrendingUp size={20} />
          </div>
        </div>
        <div className="mt-3">
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {formatCurrency(summary.grossProfit)}
          </h3>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            {renderGrowth(summary.profitGrowth)}
            <span className="text-[11px] text-slate-400">
              {t('analytics.vs_prev_period')}
            </span>
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{t('analytics.profit_margin_label')}:</span>
          <strong className="text-emerald-600 dark:text-emerald-400 font-bold">
            {summary.grossMarginPercent.toFixed(1)}%
          </strong>
        </div>
      </div>

      {/* Card 3: Completed Orders */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-sky-500/40 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            {t('analytics.kpi_orders')}
          </span>
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Icons.ShoppingBag size={20} />
          </div>
        </div>
        <div className="mt-3">
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {formatNumber(summary.totalOrders)}
          </h3>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            {renderGrowth(summary.ordersGrowth)}
            <span className="text-[11px] text-slate-400">
              {t('analytics.vs_prev_period')}
            </span>
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{t('analytics.units_sold_short')}:</span>
          <strong className="text-slate-700 dark:text-slate-200 font-semibold">
            {formatNumber(summary.totalUnitsSold)}
          </strong>
        </div>
      </div>

      {/* Card 4: Average Order Value (AOV) */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-amber-500/40 transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            {t('analytics.kpi_aov')}
          </span>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Icons.Percent size={20} />
          </div>
        </div>
        <div className="mt-3">
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {formatCurrency(summary.averageOrderValue)}
          </h3>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            {renderGrowth(summary.aovGrowth)}
            <span className="text-[11px] text-slate-400">
              {t('analytics.vs_prev_period')}
            </span>
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{t('analytics.conversion_rate')}:</span>
          <strong className="text-indigo-600 dark:text-indigo-400 font-bold">
            {summary.conversionRate.toFixed(2)}%
          </strong>
        </div>
      </div>
    </div>
  );
};
