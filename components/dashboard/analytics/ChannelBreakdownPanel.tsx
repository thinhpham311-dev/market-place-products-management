'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { ChannelPerformance, SalesChannelFilter } from './salesAnalyticsUtils';

interface ChannelBreakdownPanelProps {
  channels: ChannelPerformance[];
  selectedChannel: SalesChannelFilter;
  onSelectChannel: (channel: SalesChannelFilter) => void;
  detailed?: boolean;
}

export const ChannelBreakdownPanel: React.FC<ChannelBreakdownPanelProps> = ({
  channels,
  selectedChannel,
  onSelectChannel,
  detailed = false,
}) => {
  const { t, formatCurrency, formatNumber } = useTranslation();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const totalRevenue = channels.reduce((s, c) => s + c.revenue, 0);
  const activeHoverChannel = channels.find(
    (c) => c.key === (hoveredKey ?? (selectedChannel !== 'all' ? selectedChannel : null))
  );

  // Donut SVG geometry
  const size = 180;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = channels.reduce<
    (ChannelPerformance & { dashLength: number; dashOffset: number })[]
  >((acc, ch) => {
    const fraction = totalRevenue > 0 ? ch.revenue / totalRevenue : 0;
    const dashLength = fraction * circumference;
    const prevUsed = acc.reduce((sum, item) => sum + item.dashLength, 0);
    acc.push({
      ...ch,
      dashLength,
      dashOffset: -prevUsed,
    });
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm flex flex-col justify-between h-full">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Icons.PieChart size={18} className="text-indigo-600 dark:text-indigo-400" />
                {t('analytics.channel_share_title')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('analytics.channel_share_sub')}
              </p>
            </div>
            {selectedChannel !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectChannel('all')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {t('analytics.channel_all')}
              </button>
            )}
          </div>

          <div
            className={`flex flex-col ${
              detailed ? 'md:flex-row md:items-center gap-8' : 'items-center gap-5'
            }`}
          >
            {/* SVG Donut Chart */}
            <div className="relative shrink-0 flex items-center justify-center">
              <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  strokeWidth={strokeWidth}
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                {segments.map((seg) => {
                  if (seg.dashLength <= 0) return null;
                  const isEmphasized =
                    hoveredKey === seg.key || selectedChannel === seg.key;
                  const isDimmed =
                    (hoveredKey !== null && hoveredKey !== seg.key) ||
                    (selectedChannel !== 'all' && selectedChannel !== seg.key);

                  return (
                    <circle
                      key={seg.key}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isEmphasized ? strokeWidth + 4 : strokeWidth}
                      strokeDasharray={`${Math.max(0, seg.dashLength - 2)} ${circumference}`}
                      strokeDashoffset={seg.dashOffset}
                      strokeLinecap="butt"
                      opacity={isDimmed ? 0.35 : 1}
                      className="transition-all duration-200 cursor-pointer"
                      onMouseEnter={() => setHoveredKey(seg.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() =>
                        onSelectChannel(selectedChannel === seg.key ? 'all' : seg.key)
                      }
                    />
                  );
                })}
              </svg>

              {/* Center Metric */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide truncate max-w-[110px]">
                  {activeHoverChannel ? activeHoverChannel.name : t('analytics.channel_all')}
                </span>
                <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 truncate max-w-[125px]">
                  {formatCurrency(
                    activeHoverChannel ? activeHoverChannel.revenue : totalRevenue
                  )}
                </span>
                {activeHoverChannel && (
                  <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                    {activeHoverChannel.sharePercent.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>

            {/* Channel Legend / Clickable Breakdown */}
            <div className="w-full space-y-2.5 flex-1">
              {channels.map((ch) => {
                const isSelected = selectedChannel === ch.key;
                return (
                  <button
                    key={ch.key}
                    type="button"
                    onMouseEnter={() => setHoveredKey(ch.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() =>
                      onSelectChannel(isSelected ? 'all' : ch.key)
                    }
                    className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                        : 'bg-slate-50/70 dark:bg-slate-800/40 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: ch.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {ch.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatNumber(ch.orders)} đơn • CVR {ch.conversionRate.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {formatCurrency(ch.revenue)}
                      </p>
                      <div className="flex items-center justify-end gap-1.5 text-[11px]">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          {ch.sharePercent.toFixed(1)}%
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          +{ch.growthRate.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Channel Comparison Table when on Channels Tab */}
      {detailed && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              So sánh chi tiết hiệu quả từng kênh bán
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Bao gồm doanh thu, số đơn, AOV, phí sàn ước tính và lợi nhuận ròng theo kênh
            </p>
          </div>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Kênh bán</th>
                  <th className="py-3 px-4 text-right">{t('analytics.col_revenue')}</th>
                  <th className="py-3 px-4 text-right">Tỷ trọng</th>
                  <th className="py-3 px-4 text-right">{t('analytics.kpi_orders')}</th>
                  <th className="py-3 px-4 text-right">AOV</th>
                  <th className="py-3 px-4 text-right">CVR</th>
                  <th className="py-3 px-4 text-right">Phí sàn (%)</th>
                  <th className="py-3 px-4 text-right">{t('analytics.net_profit')}</th>
                  <th className="py-3 px-4 text-right">Tăng trưởng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {channels.map((ch) => (
                  <tr
                    key={ch.key}
                    onClick={() =>
                      onSelectChannel(selectedChannel === ch.key ? 'all' : ch.key)
                    }
                    className={`transition-colors cursor-pointer ${
                      selectedChannel === ch.key
                        ? 'bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: ch.color }}
                        />
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {ch.name}
                          </span>
                          <p className="text-[11px] text-slate-400">
                            {ch.productCount} SKU đang bán
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white">
                      {formatCurrency(ch.revenue)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-slate-600 dark:text-slate-300">
                      {ch.sharePercent.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-700 dark:text-slate-300">
                      {formatNumber(ch.orders)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-700 dark:text-slate-300">
                      {formatCurrency(ch.aov)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                      {ch.conversionRate.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-4 text-right text-rose-600 dark:text-rose-400">
                      -{formatCurrency(ch.platformFee)}{' '}
                      <span className="text-[10px] text-slate-400">
                        ({(ch.feeRate * 100).toFixed(1)}%)
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(ch.netProfit)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                        +{ch.growthRate.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
