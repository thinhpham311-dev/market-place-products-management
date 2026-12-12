'use client';

import React, { useMemo, useState } from 'react';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { SalesTimePoint } from './salesAnalyticsUtils';

interface RevenueTrendChartProps {
  data: SalesTimePoint[];
}

export const RevenueTrendChart: React.FC<RevenueTrendChartProps> = ({ data }) => {
  const { t, formatCurrency, formatNumber, fromVnd, currencySymbol } = useTranslation();
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [showPrevPeriod, setShowPrevPeriod] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartWidth = 760;
  const chartHeight = 290;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const maxValue = useMemo(() => {
    const rawMax = data.reduce(
      (max, pt) => Math.max(max, pt.revenue, showPrevPeriod ? pt.prevRevenue : 0),
      0
    );
    if (rawMax <= 0) return 1000000;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
    return Math.ceil((rawMax * 1.12) / magnitude) * magnitude;
  }, [data, showPrevPeriod]);

  const yTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      value: maxValue * ratio,
      y: padTop + innerH - ratio * innerH,
    }));
  }, [maxValue, innerH]);

  const formatCompactAxis = (vndValue: number) => {
    const converted = fromVnd(vndValue);
    if (converted === 0) return '0';
    if (converted >= 1_000_000_000) {
      return `${(converted / 1_000_000_000).toFixed(1)}B`;
    }
    if (converted >= 1_000_000) {
      return `${(converted / 1_000_000).toFixed(converted >= 10_000_000 ? 0 : 1)}M`;
    }
    if (converted >= 1_000) {
      return `${(converted / 1_000).toFixed(converted >= 10_000 ? 0 : 1)}K`;
    }
    return `${currencySymbol}${converted.toFixed(0)}`;
  };

  const count = Math.max(1, data.length);
  const stepX = innerW / count;

  const getCenterX = (idx: number) => padLeft + stepX * idx + stepX / 2;
  const getY = (val: number) =>
    padTop + innerH - Math.min(1, Math.max(0, val / maxValue)) * innerH;

  const { revenueLinePath, revenueAreaPath, profitLinePath, prevLinePath } = useMemo(() => {
    if (data.length === 0) {
      return {
        revenueLinePath: '',
        revenueAreaPath: '',
        profitLinePath: '',
        prevLinePath: '',
      };
    }

    const cx = (idx: number) => padLeft + stepX * idx + stepX / 2;
    const cy = (val: number) =>
      padTop + innerH - Math.min(1, Math.max(0, val / maxValue)) * innerH;

    const revLine = data
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${cx(idx).toFixed(1)} ${cy(pt.revenue).toFixed(1)}`)
      .join(' ');
    const revArea = `${revLine} L ${cx(data.length - 1).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${cx(0).toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;
    const profLine = data
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${cx(idx).toFixed(1)} ${cy(pt.profit).toFixed(1)}`)
      .join(' ');
    const prevLine = data
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${cx(idx).toFixed(1)} ${cy(pt.prevRevenue).toFixed(1)}`)
      .join(' ');

    return {
      revenueLinePath: revLine,
      revenueAreaPath: revArea,
      profitLinePath: profLine,
      prevLinePath: prevLine,
    };
  }, [data, maxValue, stepX, innerH]);

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const activeDelta =
    activePoint && activePoint.prevRevenue > 0
      ? ((activePoint.revenue - activePoint.prevRevenue) / activePoint.prevRevenue) * 100
      : 0;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Icons.BarChart3 size={18} className="text-indigo-600 dark:text-indigo-400" />
            {t('analytics.chart_title')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t('analytics.chart_subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPrevPeriod((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
              showPrevPeriod
                ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600'
            }`}
          >
            <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400 inline-block" />
            {t('analytics.legend_prev')}
          </button>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                chartType === 'bar'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t('analytics.chart_bar')}
            </button>
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                chartType === 'line'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t('analytics.chart_line')}
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 flex-wrap text-xs mb-3">
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
          <span className="font-medium">{t('analytics.legend_revenue')}</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
          <span className="font-medium">{t('analytics.legend_profit')}</span>
        </div>
        {showPrevPeriod && (
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <span className="w-3.5 h-0.5 border-t-2 border-dashed border-slate-400" />
            <span className="font-medium">{t('analytics.legend_prev')}</span>
          </div>
        )}
      </div>

      {/* Interactive SVG Chart */}
      <div className="relative w-full overflow-x-auto custom-scrollbar">
        <div className="min-w-[540px] relative">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-auto overflow-visible select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="salesRevAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="salesRevBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#4f46e5" />
              </linearGradient>
              <linearGradient id="salesProfitBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines + Y-Axis Labels */}
            {yTicks.map((tick) => (
              <g key={tick.ratio}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={chartWidth - padRight}
                  y2={tick.y}
                  className="stroke-slate-200/80 dark:stroke-slate-800"
                  strokeWidth="1"
                  strokeDasharray={tick.ratio === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-medium"
                >
                  {formatCompactAxis(tick.value)}
                </text>
              </g>
            ))}

            {/* Hover Column Highlight */}
            {hoveredIdx !== null && (
              <rect
                x={padLeft + stepX * hoveredIdx + 2}
                y={padTop}
                width={Math.max(0, stepX - 4)}
                height={innerH}
                rx={8}
                className="fill-indigo-50/70 dark:fill-indigo-950/30 transition-all"
              />
            )}

            {/* Bar Mode */}
            {chartType === 'bar' &&
              data.map((pt, idx) => {
                const centerX = getCenterX(idx);
                const groupWidth = Math.min(34, stepX * 0.62);
                const barW = Math.max(6, groupWidth * 0.46);
                const revY = getY(pt.revenue);
                const revH = Math.max(2, padTop + innerH - revY);
                const profY = getY(pt.profit);
                const profH = Math.max(2, padTop + innerH - profY);
                const isHovered = hoveredIdx === idx;

                return (
                  <g key={pt.key}>
                    <rect
                      x={centerX - barW - 1.5}
                      y={revY}
                      width={barW}
                      height={revH}
                      rx={4}
                      fill="url(#salesRevBarGrad)"
                      opacity={hoveredIdx === null || isHovered ? 1 : 0.5}
                      className="transition-opacity duration-150"
                    />
                    <rect
                      x={centerX + 1.5}
                      y={profY}
                      width={barW}
                      height={profH}
                      rx={4}
                      fill="url(#salesProfitBarGrad)"
                      opacity={hoveredIdx === null || isHovered ? 1 : 0.5}
                      className="transition-opacity duration-150"
                    />
                  </g>
                );
              })}

            {/* Line / Area Mode */}
            {chartType === 'line' && (
              <g>
                <path d={revenueAreaPath} fill="url(#salesRevAreaGrad)" />
                <path
                  d={revenueLinePath}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={profitLinePath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {data.map((pt, idx) => {
                  const cx = getCenterX(idx);
                  const isHovered = hoveredIdx === idx;
                  return (
                    <g key={pt.key}>
                      <circle
                        cx={cx}
                        cy={getY(pt.revenue)}
                        r={isHovered ? 5.5 : 3.5}
                        fill="#6366f1"
                        className="stroke-white dark:stroke-slate-900 transition-all"
                        strokeWidth="2"
                      />
                      <circle
                        cx={cx}
                        cy={getY(pt.profit)}
                        r={isHovered ? 4.5 : 3}
                        fill="#10b981"
                        className="stroke-white dark:stroke-slate-900 transition-all"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* Previous Period Dashed Line Overlay */}
            {showPrevPeriod && (
              <path
                d={prevLinePath}
                fill="none"
                className="stroke-slate-400 dark:stroke-slate-500"
                strokeWidth="1.75"
                strokeDasharray="5 4"
                strokeLinecap="round"
              />
            )}

            {/* X-Axis Labels + Invisible Hit Targets */}
            {data.map((pt, idx) => {
              const cx = getCenterX(idx);
              const isHovered = hoveredIdx === idx;
              return (
                <g key={`x-${pt.key}`}>
                  <text
                    x={cx}
                    y={chartHeight - 12}
                    textAnchor="middle"
                    className={`text-[10.5px] font-medium transition-colors ${
                      isHovered
                        ? 'fill-indigo-600 dark:fill-indigo-400 font-bold'
                        : 'fill-slate-500 dark:fill-slate-400'
                    }`}
                  >
                    {pt.label}
                  </text>
                  <rect
                    x={padLeft + stepX * idx}
                    y={padTop}
                    width={stepX}
                    height={innerH + padBottom}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                  />
                </g>
              );
            })}
          </svg>

          {/* Floating Tooltip */}
          {activePoint && hoveredIdx !== null && (
            <div
              className="pointer-events-none absolute top-2 z-20 w-56 rounded-xl bg-slate-900/95 dark:bg-slate-800/95 text-white p-3 shadow-xl border border-slate-700/80 text-xs backdrop-blur-sm transition-all"
              style={{
                left:
                  hoveredIdx > data.length / 2
                    ? `calc(${((padLeft + stepX * hoveredIdx) / chartWidth) * 100}% - 236px)`
                    : `calc(${((padLeft + stepX * (hoveredIdx + 1)) / chartWidth) * 100}% + 8px)`,
              }}
            >
              <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-700/80">
                <span className="font-bold text-slate-100">{activePoint.fullLabel}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    activeDelta >= 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {activeDelta >= 0 ? '+' : ''}
                  {activeDelta.toFixed(1)}%
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                    {t('analytics.legend_revenue')}
                  </span>
                  <span className="font-bold text-white">
                    {formatCurrency(activePoint.revenue)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    {t('analytics.legend_profit')}
                  </span>
                  <span className="font-semibold text-emerald-300">
                    {formatCurrency(activePoint.profit)}
                  </span>
                </div>
                {showPrevPeriod && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{t('analytics.legend_prev')}</span>
                    <span className="font-medium text-slate-300">
                      {formatCurrency(activePoint.prevRevenue)}
                    </span>
                  </div>
                )}
                <div className="pt-1 mt-1 border-t border-slate-700/80 flex items-center justify-between text-[11px] text-slate-300">
                  <span>
                    {formatNumber(activePoint.orders)} đơn
                  </span>
                  <span>
                    {formatNumber(activePoint.unitsSold)} {t('analytics.units_sold_short')}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
