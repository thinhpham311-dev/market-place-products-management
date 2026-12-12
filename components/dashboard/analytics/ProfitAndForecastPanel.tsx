'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProductSalesRow, SalesSummaryMetrics } from './salesAnalyticsUtils';

interface ProfitAndForecastPanelProps {
  summary: SalesSummaryMetrics;
  products: ProductSalesRow[];
  stockoutRisks: ProductSalesRow[];
  canAccessInventory?: boolean;
}

export const ProfitAndForecastPanel: React.FC<ProfitAndForecastPanelProps> = ({
  summary,
  products,
  stockoutRisks,
  canAccessInventory = true,
}) => {
  const router = useRouter();
  const { t, tp, formatCurrency, formatNumber } = useTranslation();

  const rev = Math.max(1, summary.totalRevenue);
  const cogsPct = summary.totalRevenue > 0 ? (summary.totalCost / rev) * 100 : 0;
  const feesPct = summary.totalRevenue > 0 ? (summary.platformFees / rev) * 100 : 0;
  const netPct = summary.totalRevenue > 0 ? Math.max(0, (summary.netProfit / rev) * 100) : 0;

  const topMarginProducts = [...products]
    .filter((p) => p.revenue > 0)
    .sort((a, b) => b.marginPercent - a.marginPercent)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Row 1: Revenue-to-Net-Profit Waterfall + High Margin Products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Icons.DollarSign size={18} className="text-emerald-600 dark:text-emerald-400" />
              {t('analytics.profit_structure_title')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('analytics.profit_structure_sub')}
            </p>
          </div>

          {/* Stacked Proportion Bar */}
          <div className="space-y-2">
            <div className="w-full h-5 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-slate-500 dark:bg-slate-500 transition-all duration-500"
                style={{ width: `${cogsPct}%` }}
                title={`${t('analytics.cogs')}: ${cogsPct.toFixed(1)}%`}
              />
              <div
                className="h-full bg-amber-500 transition-all duration-500"
                style={{ width: `${feesPct}%` }}
                title={`${t('analytics.platform_fees')}: ${feesPct.toFixed(1)}%`}
              />
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${netPct}%` }}
                title={`${t('analytics.net_profit')}: ${netPct.toFixed(1)}%`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 flex-wrap gap-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-500" />
                {t('analytics.cogs')} ({cogsPct.toFixed(1)}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                {t('analytics.platform_fees')} ({feesPct.toFixed(1)}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                {t('analytics.net_profit')} ({netPct.toFixed(1)}%)
              </span>
            </div>
          </div>

          {/* Breakdown Rows */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60">
              <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 uppercase">
                {t('analytics.kpi_revenue')}
              </span>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                {formatCurrency(summary.totalRevenue)}
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">100% cơ sở</span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                {t('analytics.cogs')}
              </span>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                -{formatCurrency(summary.totalCost)}
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {cogsPct.toFixed(1)}% doanh thu
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60">
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 uppercase">
                {t('analytics.platform_fees')}
              </span>
              <p className="text-lg font-bold text-amber-700 dark:text-amber-300 mt-1">
                -{formatCurrency(summary.platformFees)}
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {feesPct.toFixed(1)}% doanh thu
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase">
                {t('analytics.net_profit')}
              </span>
              <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {formatCurrency(summary.netProfit)}
              </p>
              <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400 font-semibold">
                Biên ròng: {summary.netMarginPercent.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        {/* High-Margin Spotlight */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
            <Icons.Star size={17} className="text-amber-500" />
            Biên lợi nhuận cao nhất
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Các SKU mang lại tỷ suất sinh lời vượt trội
          </p>

          <div className="space-y-3">
            {topMarginProducts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">
                {t('analytics.empty_products')}
              </p>
            ) : (
              topMarginProducts.map((row) => (
                <div
                  key={row.product.id}
                  className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={row.product.thumbnail}
                      alt={tp(row.product.name)}
                      className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {tp(row.product.name)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Lãi: {formatCurrency(row.grossProfit)}
                      </p>
                    </div>
                  </div>
                  <Badge variant="success">{row.marginPercent.toFixed(1)}%</Badge>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Stockout Risk Forecast */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Icons.AlertTriangle size={18} className="text-rose-500" />
              {t('analytics.forecast_title')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('analytics.forecast_sub')}
            </p>
          </div>
          <Badge variant={stockoutRisks.length > 0 ? 'danger' : 'success'} size="md">
            {stockoutRisks.length} SKU cần lưu ý
          </Badge>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">{t('analytics.col_product')}</th>
                <th className="py-3 px-4 text-right">Tồn hiện tại</th>
                <th className="py-3 px-4 text-right">Tốc độ bán / ngày</th>
                <th className="py-3 px-4 text-right">Dự báo hết hàng</th>
                <th className="py-3 px-4 text-right">Doanh thu kỳ này</th>
                <th className="py-3 px-4 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {stockoutRisks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Tất cả sản phẩm hiện đều có mức tồn kho an toàn so với tốc độ bán.
                  </td>
                </tr>
              ) : (
                stockoutRisks.slice(0, 8).map((row) => {
                  const isDemo = row.product.id.startsWith('demo-');
                  return (
                    <tr
                      key={row.product.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={row.product.thumbnail}
                            alt={tp(row.product.name)}
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[240px]">
                              {tp(row.product.name)}
                            </p>
                            <p className="text-[11px] font-mono text-slate-400">
                              {row.product.sku}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800 dark:text-slate-200">
                        {formatNumber(row.stock)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-300">
                        {row.dailyVelocity.toFixed(1)} SP/ngày
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.riskLevel === 'out' ? (
                          <Badge variant="danger">{t('analytics.out_of_stock_now')}</Badge>
                        ) : row.riskLevel === 'critical' ? (
                          <Badge variant="danger">
                            Còn ~{row.daysUntilStockout} {t('analytics.days_left')}
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            Còn ~{row.daysUntilStockout ?? 14} {t('analytics.days_left')}
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(row.revenue)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canAccessInventory && !isDemo ? (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Icons.Plus size={13} />}
                            onClick={() =>
                              router.push(`/inventory/${row.product.id}/adjust?type=in`)
                            }
                          >
                            {t('analytics.restock_btn')}
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => router.push('/inventory?tab=stock&status=low')}
                          >
                            Xem kho
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
