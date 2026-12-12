'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { showToast } from '@/store/slices/uiSlice';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { useProductInventoryPermission } from '@/lib/auth/permissions';
import { Icons } from '@/components/ui/Icons';
import { Button } from '@/components/ui/Button';
import {
  AnalyticsTab,
  buildSalesAnalyticsDataset,
  CHANNEL_META,
  exportSalesReportToCsv,
  SalesChannelFilter,
  SalesChannelKey,
  SalesTimeRange,
} from './salesAnalyticsUtils';
import { SalesKpiGrid } from './SalesKpiGrid';
import { RevenueTrendChart } from './RevenueTrendChart';
import { ChannelBreakdownPanel } from './ChannelBreakdownPanel';
import { CategorySalesBreakdown } from './CategorySalesBreakdown';
import { ProductSalesTable } from './ProductSalesTable';
import { ProfitAndForecastPanel } from './ProfitAndForecastPanel';

const VALID_TABS: AnalyticsTab[] = ['overview', 'channels', 'products', 'profit'];
const VALID_RANGES: SalesTimeRange[] = ['7d', '30d', '90d', '12m'];
const VALID_CHANNELS: SalesChannelFilter[] = ['all', 'shopee', 'tiktok', 'lazada', 'website'];

export const SalesAnalyticsView: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { t, locale } = useTranslation();
  const { canAccess: canAccessProducts } = useProductInventoryPermission();

  const products = useAppSelector((s) => s.products.items);
  const categories = useAppSelector((s) => s.categories.items);
  const globalSearch = useAppSelector((s) => s.ui.globalSearch);
  const { shops, warehouses, activeShopId, activeWarehouseId } = useAppSelector(
    (s) => s.scope
  );

  const [dataMode, setDataMode] = useState<'auto' | 'live' | 'demo'>('auto');

  const tabParam = searchParams.get('tab') as AnalyticsTab | null;
  const activeTab: AnalyticsTab =
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'overview';

  const rangeParam = searchParams.get('range') as SalesTimeRange | null;
  const timeRange: SalesTimeRange =
    rangeParam && VALID_RANGES.includes(rangeParam) ? rangeParam : '30d';

  const channelParam = searchParams.get('channel') as SalesChannelFilter | null;
  const channelFilter: SalesChannelFilter =
    channelParam && VALID_CHANNELS.includes(channelParam) ? channelParam : 'all';

  const updateQuery = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => params.set(k, v));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const activeShop = shops.find((s) => s.id === activeShopId);
  const activeWarehouse = warehouses.find((w) => w.id === activeWarehouseId);

  const dataset = useMemo(
    () =>
      buildSalesAnalyticsDataset({
        products,
        categories,
        timeRange,
        channelFilter,
        activeShopId,
        activeWarehouseId,
        forceMode: dataMode,
        locale,
      }),
    [
      products,
      categories,
      timeRange,
      channelFilter,
      activeShopId,
      activeWarehouseId,
      dataMode,
      locale,
    ]
  );

  const handleExportCsv = () => {
    exportSalesReportToCsv(dataset.products, timeRange, channelFilter);
    dispatch(showToast(t('analytics.export_success')));
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const rangeOptions: { id: SalesTimeRange; label: string }[] = [
    { id: '7d', label: t('analytics.range_7d') },
    { id: '30d', label: t('analytics.range_30d') },
    { id: '90d', label: t('analytics.range_90d') },
    { id: '12m', label: t('analytics.range_12m') },
  ];

  const channelOptions: { id: SalesChannelFilter; label: string; dotColor?: string }[] = [
    { id: 'all', label: t('analytics.channel_all') },
    ...(['shopee', 'tiktok', 'lazada', 'website'] as SalesChannelKey[]).map((key) => ({
      id: key as SalesChannelFilter,
      label: CHANNEL_META[key].name,
      dotColor: CHANNEL_META[key].color,
    })),
  ];

  const tabs: { id: AnalyticsTab; label: string; icon: typeof Icons.BarChart3 }[] = [
    { id: 'overview', label: t('analytics.tab_overview'), icon: Icons.BarChart3 },
    { id: 'channels', label: t('analytics.tab_channels'), icon: Icons.PieChart },
    { id: 'products', label: t('analytics.tab_products'), icon: Icons.Package },
    { id: 'profit', label: t('analytics.tab_profit'), icon: Icons.TrendingUp },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Title & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {t('analytics.title')}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                dataset.isSimulated
                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  dataset.isSimulated ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'
                }`}
              />
              {dataset.isSimulated ? t('analytics.mode_demo') : t('analytics.mode_live')}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('analytics.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Live vs Demo Data Mode Toggle */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                !dataset.isSimulated
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t('analytics.mode_live')}
            </button>
            <button
              type="button"
              onClick={() => setDataMode('demo')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                dataset.isSimulated
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t('analytics.mode_demo')}
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icons.Printer size={15} />}
            onClick={handlePrint}
            className="print:hidden"
          >
            {t('analytics.print_report')}
          </Button>

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Icons.Download size={15} />}
            onClick={handleExportCsv}
            className="print:hidden"
          >
            {t('analytics.export_csv')}
          </Button>
        </div>
      </div>

      {/* Scope Context + Simulated Data Notice Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/30 dark:from-slate-900 dark:via-indigo-950/20 dark:to-emerald-950/20 border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <Icons.Store size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {t('analytics.scope_label')}
              </span>
              {activeWarehouse ? (
                <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80">
                  {activeWarehouse.name} [{activeWarehouse.code}]
                </span>
              ) : activeShop ? (
                <span className="font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100/70 dark:bg-indigo-950/60 px-2 py-0.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80">
                  {activeShop.name}
                </span>
              ) : (
                <span className="font-bold text-slate-800 dark:text-slate-200 bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 rounded-lg">
                  {t('analytics.scope_all')}
                </span>
              )}
            </div>
            {dataset.isSimulated && !dataset.hasRealSalesData && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1">
                <Icons.Info size={12} className="shrink-0" />
                <span>{t('analytics.demo_notice')}</span>
              </p>
            )}
          </div>
        </div>

        {/* Time Range Selector */}
        <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 shrink-0 self-start sm:self-center">
          <Icons.Calendar size={14} className="text-slate-400 ml-1.5 mr-0.5 hidden sm:block" />
          {rangeOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateQuery({ range: opt.id })}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                timeRange === opt.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-Tabs & Channel Filter Bar */}
      <div className="sticky top-16 z-20 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md pt-1 pb-2 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
        {/* Sub-Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar scrollbar-thin">
          {tabs.map((tabItem) => {
            const Icon = tabItem.icon;
            const isActive = activeTab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => updateQuery({ tab: tabItem.id })}
                className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon size={15} />
                {tabItem.label}
              </button>
            );
          })}
        </div>

        {/* Channel Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar scrollbar-thin">
          {channelOptions.map((ch) => {
            const isActive = channelFilter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => updateQuery({ channel: ch.id })}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-white dark:bg-slate-900 border-indigo-500 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'bg-white/60 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {ch.dotColor && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ch.dotColor }}
                  />
                )}
                {ch.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Cards (Always visible at top of report) */}
      <SalesKpiGrid summary={dataset.summary} />

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <RevenueTrendChart data={dataset.timeSeries} />
            </div>
            <div>
              <ChannelBreakdownPanel
                channels={dataset.channels}
                selectedChannel={channelFilter}
                onSelectChannel={(ch) => updateQuery({ channel: ch })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <ProductSalesTable
                rows={dataset.products}
                globalSearch={globalSearch}
                canAccessProducts={canAccessProducts}
                compact
                onViewAll={() => updateQuery({ tab: 'products' })}
              />
            </div>
            <div>
              <CategorySalesBreakdown categories={dataset.categories} />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'channels' && (
        <div className="space-y-6">
          <ChannelBreakdownPanel
            channels={dataset.channels}
            selectedChannel={channelFilter}
            onSelectChannel={(ch) => updateQuery({ channel: ch })}
            detailed
          />
          <RevenueTrendChart data={dataset.timeSeries} />
        </div>
      )}

      {activeTab === 'products' && (
        <div className="space-y-6">
          <ProductSalesTable
            rows={dataset.products}
            globalSearch={globalSearch}
            canAccessProducts={canAccessProducts}
          />
          <CategorySalesBreakdown categories={dataset.categories} />
        </div>
      )}

      {activeTab === 'profit' && (
        <ProfitAndForecastPanel
          summary={dataset.summary}
          products={dataset.products}
          stockoutRisks={dataset.stockoutRisks}
          canAccessInventory={canAccessProducts}
        />
      )}
    </div>
  );
};
