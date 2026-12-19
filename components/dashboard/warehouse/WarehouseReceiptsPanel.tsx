'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ReceiptType, WarehouseReceipt } from '@/types/warehouse';
import { IWarehouse } from '@/types/scope';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useWarehousePermissions } from '@/lib/auth/permissions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { ReceiptDetailModal } from './ReceiptDetailModal';

interface WarehouseReceiptsPanelProps {
  activeWarehouseId: string;
  warehouses: IWarehouse[];
  refreshKey?: number;
  onOpenStockOperation: (type: ReceiptType) => void;
}

export const WarehouseReceiptsPanel: React.FC<WarehouseReceiptsPanelProps> = ({
  activeWarehouseId,
  warehouses,
  refreshKey = 0,
  onOpenStockOperation,
}) => {
  const perms = useWarehousePermissions();
  const [manualWhId, setManualWhId] = useState<string>('');
  const selectedWhId =
    manualWhId || (activeWarehouseId !== 'all' ? activeWarehouseId : warehouses[0]?.id || '');

  const [typeFilter, setTypeFilter] = useState<'ALL' | ReceiptType>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [lookupId, setLookupId] = useState('');
  const [localReloadKey, setLocalReloadKey] = useState(0);

  const [receipts, setReceipts] = useState<WarehouseReceipt[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [detailReceiptId, setDetailReceiptId] = useState<string | null>(null);
  const [detailInitial, setDetailInitial] = useState<WarehouseReceipt | null>(null);

  useEffect(() => {
    if (!selectedWhId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await WarehouseService.getWarehouseReceipts(selectedWhId, {
          type: typeFilter !== 'ALL' ? typeFilter : undefined,
          limit: 50,
        });
        if (!cancelled) setReceipts(data);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(getApiErrorMessage(err));
          setReceipts([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedWhId, typeFilter, refreshKey, localReloadKey]);

  const triggerReload = () => setLocalReloadKey((k) => k + 1);

  const filteredReceipts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return receipts.filter((r) => {
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q) ||
        (r.supplierName || '').toLowerCase().includes(q) ||
        (r.destination || '').toLowerCase().includes(q) ||
        (r.referenceCode || '').toLowerCase().includes(q)
      );
    });
  }, [receipts, typeFilter, searchTerm]);

  const handleLookupReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    setDetailInitial(null);
    setDetailReceiptId(lookupId.trim());
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedWhId}
            onChange={(e) => setManualWhId(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                [{w.code}] {w.name}
              </option>
            ))}
          </select>

          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(['ALL', 'INBOUND', 'OUTBOUND', 'ADJUSTMENT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  typeFilter === t
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t === 'ALL'
                  ? 'Tất cả'
                  : t === 'INBOUND'
                  ? 'Nhập kho'
                  : t === 'OUTBOUND'
                  ? 'Xuất kho'
                  : 'Kiểm kê'}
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

        <div className="flex flex-wrap items-center gap-2">
          {perms.canCreateInbound && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Icons.Plus size={13} />}
              onClick={() => onOpenStockOperation('INBOUND')}
            >
              Nhập kho
            </Button>
          )}
          {perms.canCreateOutbound && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Icons.Minus size={13} />}
              onClick={() => onOpenStockOperation('OUTBOUND')}
            >
              Xuất kho
            </Button>
          )}
          {perms.canCreateAdjustment && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Icons.Sliders size={13} />}
              onClick={() => onOpenStockOperation('ADJUSTMENT')}
            >
              Kiểm kê
            </Button>
          )}
        </div>
      </div>

      {/* Search & Direct Receipt ID Lookup */}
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
            placeholder="Lọc theo mã phiếu, nhà cung cấp, lý do, mã tham chiếu..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
          />
        </div>

        <form onSubmit={handleLookupReceipt} className="flex items-center gap-2">
          <input
            type="text"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="Tra cứu nhanh bằng Receipt ID (GET /receipts/:receiptId)..."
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
            <span>Không thể tải danh sách phiếu từ API kho: {errorMsg}</span>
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

      {/* Receipts Table */}
      <div className="overflow-x-auto custom-scrollbar rounded-xl border border-slate-200/80 dark:border-slate-800">
        <table className="w-full min-w-[720px] text-left text-xs text-slate-600 dark:text-slate-300">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-3 px-4 font-semibold">Mã phiếu</th>
              <th className="py-3 px-4 font-semibold">Loại nghiệp vụ</th>
              <th className="py-3 px-4 font-semibold">Mặt hàng / SL</th>
              <th className="py-3 px-4 font-semibold">Đối tác / Lý do</th>
              <th className="py-3 px-4 font-semibold">Thời gian</th>
              <th className="py-3 px-4 font-semibold text-right">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Đang tải danh sách phiếu nhập/xuất...
                </td>
              </tr>
            ) : filteredReceipts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Chưa có phiếu nhập/xuất nào cho kho này.
                </td>
              </tr>
            ) : (
              filteredReceipts.map((r) => (
                <tr
                  key={r.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {r.code}
                    </div>
                    {r.referenceCode && (
                      <div className="font-mono text-[10px] text-slate-400">
                        Ref: {r.referenceCode}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <Badge
                      variant={
                        r.type === 'INBOUND'
                          ? 'success'
                          : r.type === 'OUTBOUND'
                          ? 'danger'
                          : 'purple'
                      }
                    >
                      {r.type === 'INBOUND'
                        ? 'Nhập kho'
                        : r.type === 'OUTBOUND'
                        ? 'Xuất kho'
                        : 'Kiểm kê'}
                    </Badge>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {r.totalQuantity.toLocaleString('vi-VN')} đơn vị
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {r.totalItems || r.items.length} SKU
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {r.reason || r.supplierName || r.destination || '—'}
                    </div>
                    {r.createdBy && (
                      <div className="text-[10px] text-slate-400">Người lập: {r.createdBy}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                    {new Date(r.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Icons.Eye size={13} />}
                      onClick={() => {
                        setDetailInitial(r);
                        setDetailReceiptId(r.id);
                      }}
                    >
                      Xem phiếu
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ReceiptDetailModal
        isOpen={Boolean(detailReceiptId)}
        receiptId={detailReceiptId}
        initialReceipt={detailInitial}
        onClose={() => {
          setDetailReceiptId(null);
          setDetailInitial(null);
        }}
      />
    </div>
  );
};
