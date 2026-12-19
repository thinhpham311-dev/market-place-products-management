'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { IWarehouse } from '@/types/scope';
import { InventoryLog } from '@/types/product';
import { StockMovement } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { InventoryLogsTable } from '@/components/dashboard/inventory/InventoryLogsTable';
import { ReceiptDetailModal } from './ReceiptDetailModal';

interface WarehouseMovementsPanelProps {
  activeWarehouseId: string;
  warehouses: IWarehouse[];
  fallbackLogs: InventoryLog[];
  refreshKey?: number;
}

const MOVEMENT_BADGES: Record<
  string,
  { label: string; variant: 'success' | 'danger' | 'purple' | 'info' | 'warning' }
> = {
  INBOUND: { label: 'Nhập kho', variant: 'success' },
  OUTBOUND: { label: 'Xuất kho', variant: 'danger' },
  ADJUSTMENT: { label: 'Kiểm kê', variant: 'purple' },
  TRANSFER_IN: { label: 'Nhận chuyển kho', variant: 'info' },
  TRANSFER_OUT: { label: 'Xuất chuyển kho', variant: 'warning' },
};

export const WarehouseMovementsPanel: React.FC<WarehouseMovementsPanelProps> = ({
  activeWarehouseId,
  warehouses,
  fallbackLogs,
  refreshKey = 0,
}) => {
  const [manualWhId, setManualWhId] = useState<string>('');
  const selectedWhId =
    manualWhId || (activeWarehouseId !== 'all' ? activeWarehouseId : warehouses[0]?.id || '');

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [skuSearch, setSkuSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'api' | 'local'>('api');
  const [localReloadKey, setLocalReloadKey] = useState(0);

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectReceiptId, setInspectReceiptId] = useState<string | null>(null);

  useEffect(() => {
    if (viewMode !== 'api' || !selectedWhId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await WarehouseService.getStockMovements(selectedWhId, {
          type: typeFilter !== 'ALL' ? typeFilter : undefined,
          sku: skuSearch.trim() || undefined,
          limit: 100,
        });
        if (!cancelled) setMovements(list);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(getApiErrorMessage(err));
          setMovements([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedWhId, typeFilter, skuSearch, refreshKey, viewMode, localReloadKey]);

  const triggerReload = () => setLocalReloadKey((k) => k + 1);

  const filteredMovements = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false;
      if (!q) return true;
      return (
        m.sku.toLowerCase().includes(q) ||
        m.productName.toLowerCase().includes(q) ||
        (m.referenceCode || '').toLowerCase().includes(q) ||
        (m.reason || '').toLowerCase().includes(q)
      );
    });
  }, [movements, typeFilter, skuSearch]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('api')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                viewMode === 'api'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Thẻ kho API
            </button>
            <button
              type="button"
              onClick={() => setViewMode('local')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                viewMode === 'local'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Nhật ký cục bộ ({fallbackLogs.length})
            </button>
          </div>

          {viewMode === 'api' && (
            <>
              <select
                value={selectedWhId}
                onChange={(e) => setManualWhId(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none cursor-pointer"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none cursor-pointer"
              >
                <option value="ALL">Tất cả biến động</option>
                <option value="INBOUND">Nhập kho (INBOUND)</option>
                <option value="OUTBOUND">Xuất kho (OUTBOUND)</option>
                <option value="ADJUSTMENT">Kiểm kê (ADJUSTMENT)</option>
                <option value="TRANSFER_IN">Nhận chuyển kho (TRANSFER_IN)</option>
                <option value="TRANSFER_OUT">Xuất chuyển kho (TRANSFER_OUT)</option>
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => triggerReload()}
                leftIcon={
                  <Icons.RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                }
              >
                Làm mới
              </Button>
            </>
          )}
        </div>

        {viewMode === 'api' && (
          <div className="relative w-full lg:w-64">
            <Icons.Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={skuSearch}
              onChange={(e) => setSkuSearch(e.target.value)}
              placeholder="Lọc theo SKU, tên SP, mã phiếu..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
            />
          </div>
        )}
      </div>

      {viewMode === 'local' ? (
        <InventoryLogsTable logs={fallbackLogs} />
      ) : (
        <>
          {errorMsg && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icons.AlertTriangle size={15} className="shrink-0" />
                <span>Chưa tải được Thẻ kho từ API ({errorMsg}). Bạn có thể chuyển sang tab Nhật ký cục bộ.</span>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('local')}
                className="font-semibold underline cursor-pointer shrink-0"
              >
                Xem nhật ký cục bộ
              </button>
            </div>
          )}

          <div className="overflow-x-auto custom-scrollbar rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full min-w-[760px] text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Thời gian</th>
                  <th className="py-3 px-4 font-semibold">SKU / Sản phẩm</th>
                  <th className="py-3 px-4 font-semibold">Nghiệp vụ</th>
                  <th className="py-3 px-4 font-semibold text-right">Trước</th>
                  <th className="py-3 px-4 font-semibold text-right">Biến động</th>
                  <th className="py-3 px-4 font-semibold text-right">Sau</th>
                  <th className="py-3 px-4 font-semibold">Chứng từ / Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Đang tải thẻ kho (Stock Movements)...
                    </td>
                  </tr>
                ) : filteredMovements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Chưa có lịch sử biến động tồn kho nào cho kho này.
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map((m) => {
                    const badge = MOVEMENT_BADGES[m.type] || {
                      label: m.type,
                      variant: 'info' as const,
                    };
                    const isPositive = m.quantityChange > 0;
                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {m.productName}
                          </div>
                          <div className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                            {m.sku}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-500">
                          {m.beforeQuantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold">
                          <span className={isPositive ? 'text-emerald-600' : 'text-rose-600'}>
                            {isPositive ? `+${m.quantityChange}` : m.quantityChange}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-100">
                          {m.afterQuantity}
                        </td>
                        <td className="py-3 px-4">
                          {m.referenceId &&
                          (m.referenceType?.toUpperCase().includes('RECEIPT') ||
                            m.type === 'INBOUND' ||
                            m.type === 'OUTBOUND' ||
                            m.type === 'ADJUSTMENT') ? (
                            <button
                              type="button"
                              onClick={() => setInspectReceiptId(m.referenceId || null)}
                              className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              {m.referenceCode || m.referenceId}
                            </button>
                          ) : m.referenceCode ? (
                            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              {m.referenceCode}
                            </span>
                          ) : null}
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {m.reason || m.note || '—'}
                          </div>
                          {m.performedBy && (
                            <div className="text-[10px] text-slate-400">
                              Thực hiện: {m.performedBy}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <ReceiptDetailModal
        isOpen={Boolean(inspectReceiptId)}
        receiptId={inspectReceiptId}
        onClose={() => setInspectReceiptId(null)}
      />
    </div>
  );
};
