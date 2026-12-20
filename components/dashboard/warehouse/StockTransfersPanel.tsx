'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppDispatch } from '@/store/hooks';
import { showErrorToast, showToast } from '@/store/slices/uiSlice';
import { IShop, IWarehouse } from '@/types/scope';
import { StockTransfer, TransferStatus } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useWarehousePermissions } from '@/lib/auth/permissions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { TransferDetailModal } from './TransferDetailModal';

interface StockTransfersPanelProps {
  shops: IShop[];
  warehouses: IWarehouse[];
  activeShopId: string;
  refreshKey?: number;
  onOpenCreateTransfer: () => void;
  onOpenQuickTransfer?: () => void;
  onTransferChanged?: () => void;
}

const STATUS_BADGE: Record<
  TransferStatus,
  { label: string; variant: 'warning' | 'info' | 'success' | 'danger' }
> = {
  PENDING: { label: 'Chờ xuất kho', variant: 'warning' },
  IN_TRANSIT: { label: 'Đang vận chuyển', variant: 'info' },
  COMPLETED: { label: 'Hoàn tất', variant: 'success' },
  CANCELLED: { label: 'Đã hủy', variant: 'danger' },
};

export const StockTransfersPanel: React.FC<StockTransfersPanelProps> = ({
  shops,
  warehouses,
  activeShopId,
  refreshKey = 0,
  onOpenCreateTransfer,
  onOpenQuickTransfer,
  onTransferChanged,
}) => {
  const dispatch = useAppDispatch();
  const perms = useWarehousePermissions();

  const [manualShopId, setManualShopId] = useState<string>('');
  const selectedShopId =
    manualShopId || (activeShopId !== 'all' ? activeShopId : shops[0]?.id || '');

  const [statusFilter, setStatusFilter] = useState<'ALL' | TransferStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [lookupId, setLookupId] = useState('');
  const [localReloadKey, setLocalReloadKey] = useState(0);

  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyTransferId, setBusyTransferId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [detailTransferId, setDetailTransferId] = useState<string | null>(null);
  const [detailInitial, setDetailInitial] = useState<StockTransfer | null>(null);

  useEffect(() => {
    if (!selectedShopId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await WarehouseService.getTransfersByShop(selectedShopId, {
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          limit: 50,
        });
        if (!cancelled) setTransfers(data);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(getApiErrorMessage(err));
          setTransfers([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedShopId, statusFilter, refreshKey, localReloadKey]);

  const triggerReload = () => setLocalReloadKey((k) => k + 1);

  const resolveWhLabel = useCallback(
    (whId: string, name?: string, code?: string) => {
      if (name) return code ? `[${code}] ${name}` : name;
      const found = warehouses.find((w) => w.id === whId);
      return found ? `[${found.code}] ${found.name}` : whId;
    },
    [warehouses],
  );

  const filteredTransfers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transfers.filter((tr) => {
      if (statusFilter !== 'ALL' && tr.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tr.code.toLowerCase().includes(q) ||
        (tr.reason || '').toLowerCase().includes(q) ||
        resolveWhLabel(tr.fromWarehouseId, tr.fromWarehouseName, tr.fromWarehouseCode)
          .toLowerCase()
          .includes(q) ||
        resolveWhLabel(tr.toWarehouseId, tr.toWarehouseName, tr.toWarehouseCode)
          .toLowerCase()
          .includes(q)
      );
    });
  }, [transfers, statusFilter, searchTerm, resolveWhLabel]);

  const handleQuickAction = async (
    tr: StockTransfer,
    action: 'dispatch' | 'receive' | 'cancel',
  ) => {
    setBusyTransferId(tr.id);
    try {
      if (action === 'dispatch') {
        await WarehouseService.dispatchStockTransfer(tr.id);
        dispatch(showToast(`Đã xuất chuyển phiếu ${tr.code} (IN_TRANSIT)!`));
      } else if (action === 'receive') {
        await WarehouseService.receiveStockTransfer(tr.id);
        dispatch(showToast(`Đã nhận hàng hoàn tất phiếu ${tr.code} (COMPLETED)!`));
      } else {
        await WarehouseService.cancelStockTransfer(tr.id, {
          reason: 'Hủy trực tiếp từ danh sách điều chuyển',
        });
        dispatch(showToast(`Đã hủy phiếu điều chuyển ${tr.code}.`));
      }
      triggerReload();
      onTransferChanged?.();
    } catch (err) {
      dispatch(showErrorToast(getApiErrorMessage(err)));
    } finally {
      setBusyTransferId(null);
    }
  };

  const handleLookupTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    setDetailInitial(null);
    setDetailTransferId(lookupId.trim());
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedShopId}
            onChange={(e) => setManualShopId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {shops.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.code}] {s.name}
              </option>
            ))}
          </select>

          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-x-auto">
            {(['ALL', 'PENDING', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {st === 'ALL'
                  ? 'Tất cả'
                  : st === 'PENDING'
                  ? 'Chờ xuất'
                  : st === 'IN_TRANSIT'
                  ? 'Đang chuyển'
                  : st === 'COMPLETED'
                  ? 'Hoàn tất'
                  : 'Đã hủy'}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => triggerReload()}
            leftIcon={<Icons.RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
          >
            Làm mới
          </Button>
        </div>

        {perms.canCreateTransfer && (
          <div className="flex flex-wrap items-center gap-2">
            {onOpenQuickTransfer && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                leftIcon={<Icons.Zap size={14} />}
                onClick={onOpenQuickTransfer}
              >
                Chuyển Kho Nhanh
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Icons.Plus size={14} />}
              onClick={onOpenCreateTransfer}
            >
              Tạo Phiếu Điều Chuyển
            </Button>
          </div>
        )}
      </div>

      {/* Search + Direct Lookup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="relative">
          <Icons.Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã phiếu, kho nguồn, kho đích, lý do..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
          />
        </div>

        <form onSubmit={handleLookupTransfer} className="flex items-center gap-2">
          <input
            type="text"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="Tra cứu nhanh theo Transfer ID (GET /transfers/:transferId)..."
            className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
          />
          <Button type="submit" variant="outline" size="sm" leftIcon={<Icons.Eye size={13} />}>
            Tra cứu
          </Button>
        </form>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icons.AlertTriangle size={15} className="shrink-0" />
            <span>Chưa tải được danh sách điều chuyển từ API: {errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => triggerReload()}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Transfers table */}
      <div className="overflow-x-auto custom-scrollbar rounded-xl border border-slate-200/80 dark:border-slate-800">
        <table className="w-full min-w-[780px] text-left text-xs text-slate-600 dark:text-slate-300">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-3 px-4 font-semibold">Mã phiếu</th>
              <th className="py-3 px-4 font-semibold">Lộ trình kho</th>
              <th className="py-3 px-4 font-semibold">Số lượng</th>
              <th className="py-3 px-4 font-semibold">Trạng thái</th>
              <th className="py-3 px-4 font-semibold">Ngày tạo</th>
              <th className="py-3 px-4 font-semibold text-right">Thao tác luồng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Đang tải danh sách phiếu điều chuyển kho...
                </td>
              </tr>
            ) : filteredTransfers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Chưa có phiếu điều chuyển nào cho cửa hàng này.
                </td>
              </tr>
            ) : (
              filteredTransfers.map((tr) => {
                const badge = STATUS_BADGE[tr.status];
                const isBusy = busyTransferId === tr.id;
                return (
                  <tr
                    key={tr.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        {tr.code}
                      </div>
                      {tr.reason && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                          {tr.reason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {resolveWhLabel(
                          tr.fromWarehouseId,
                          tr.fromWarehouseName,
                          tr.fromWarehouseCode,
                        )}
                      </div>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        →{' '}
                        {resolveWhLabel(tr.toWarehouseId, tr.toWarehouseName, tr.toWarehouseCode)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {tr.totalQuantity.toLocaleString('vi-VN')} đơn vị
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        {tr.items.length} SKU
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {new Date(tr.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {perms.canOperateTransfer && tr.status === 'PENDING' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            className="h-7 px-2 text-[11px]"
                            isLoading={isBusy}
                            onClick={() => void handleQuickAction(tr, 'dispatch')}
                          >
                            Xuất chuyển
                          </Button>
                        )}
                        {perms.canOperateTransfer && tr.status === 'IN_TRANSIT' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2 text-[11px]"
                            isLoading={isBusy}
                            onClick={() => void handleQuickAction(tr, 'receive')}
                          >
                            Nhận hàng
                          </Button>
                        )}
                        {perms.canOperateTransfer &&
                          (tr.status === 'PENDING' || tr.status === 'IN_TRANSIT') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px] text-rose-500 border-rose-200 dark:border-rose-900"
                              disabled={isBusy}
                              onClick={() => void handleQuickAction(tr, 'cancel')}
                            >
                              Hủy
                            </Button>
                          )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => {
                            setDetailInitial(tr);
                            setDetailTransferId(tr.id);
                          }}
                          leftIcon={<Icons.Eye size={12} />}
                        >
                          Chi tiết
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TransferDetailModal
        isOpen={Boolean(detailTransferId)}
        transferId={detailTransferId}
        initialTransfer={detailInitial}
        onClose={() => {
          setDetailTransferId(null);
          setDetailInitial(null);
        }}
        onUpdated={() => {
          triggerReload();
          onTransferChanged?.();
        }}
      />
    </div>
  );
};
