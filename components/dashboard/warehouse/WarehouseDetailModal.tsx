'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch } from '@/store/hooks';
import { setActiveWarehouse } from '@/store/slices/scopeSlice';
import { IWarehouse } from '@/types/scope';
import { WarehouseDetail, WarehouseStockSummary } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

interface WarehouseDetailModalProps {
  isOpen: boolean;
  warehouse: IWarehouse | null;
  shopName?: string;
  onClose: () => void;
}

export const WarehouseDetailModal: React.FC<WarehouseDetailModalProps> = ({
  isOpen,
  warehouse,
  shopName,
  onClose,
}) => {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const [detail, setDetail] = useState<WarehouseDetail | null>(null);
  const [summary, setSummary] = useState<WarehouseStockSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !warehouse) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setApiNotice(null);
      setDetail(null);
      setSummary(null);

      const [detailRes, summaryRes] = await Promise.allSettled([
        WarehouseService.getWarehouseById(warehouse.id),
        WarehouseService.getWarehouseStockSummary(warehouse.id),
      ]);

      if (!active) return;

      if (detailRes.status === 'fulfilled' && detailRes.value) {
        setDetail(detailRes.value);
      }
      if (summaryRes.status === 'fulfilled' && summaryRes.value) {
        setSummary(summaryRes.value);
      }
      if (detailRes.status === 'rejected' && summaryRes.status === 'rejected') {
        setApiNotice(getApiErrorMessage(detailRes.reason));
      }

      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [isOpen, warehouse]);

  if (!warehouse) return null;

  const displayName = detail?.name || warehouse.name;
  const displayCode = detail?.code || warehouse.code;
  const displayStatus = detail?.status || warehouse.status;
  const displayAddress = detail?.address || warehouse.address;
  const displayManager = detail?.managerName || warehouse.managerName;
  const displayPhone = detail?.phone || warehouse.phone;
  const capacity = summary?.capacity || detail?.capacity || warehouse.capacity || 10000;
  const currentQty =
    summary?.totalQuantity ?? detail?.currentStockCount ?? warehouse.currentStockCount ?? 0;
  const utilization =
    summary?.utilizationPercent ??
    (capacity > 0 ? Math.min(100, Math.round((currentQty / capacity) * 100)) : 0);

  const handleOpenInventory = () => {
    dispatch(setActiveWarehouse(warehouse.id));
    onClose();
    router.push('/inventory?tab=stock');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${displayName} [${displayCode}]`}
      description="Chi tiết kho hàng (GET /:warehouseId) & tổng quan tồn kho trực tiếp (GET /:warehouseId/summary)."
      maxWidth="2xl"
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            leftIcon={<Icons.Boxes size={14} />}
            onClick={handleOpenInventory}
          >
            Mở Vận hành Kho này
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-xs">
        {loading && (
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span>Đang đồng bộ dữ liệu chi tiết & tổng quan từ API...</span>
          </div>
        )}

        {apiNotice && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <Icons.Info size={14} className="shrink-0" />
            <span>Đang hiển thị thông tin cục bộ (API kho: {apiNotice}).</span>
          </div>
        )}

        {/* Header meta */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-600 text-white font-bold text-sm flex items-center justify-center shadow-sm">
              {displayCode}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {displayName}
                </h4>
                <Badge variant={displayStatus === 'ACTIVE' ? 'success' : 'neutral'}>
                  {displayStatus === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm dừng'}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Trực thuộc: <strong>{shopName || warehouse.shopId}</strong> • ID:{' '}
                <span className="font-mono">{warehouse.id}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Tổng tồn kho
            </span>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 font-mono">
              {currentQty.toLocaleString('vi-VN')}
            </div>
            <span className="text-[10px] text-slate-400">
              Khả dụng: {(summary?.availableQuantity ?? currentQty).toLocaleString('vi-VN')}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Tổng SKU
            </span>
            <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-0.5 font-mono">
              {summary?.totalSkus ?? '—'}
            </div>
            <span className="text-[10px] text-slate-400">
              Đang giữ chỗ: {summary?.reservedQuantity ?? 0}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Sắp hết / Hết
            </span>
            <div className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-0.5 font-mono">
              {summary ? `${summary.lowStockCount} / ${summary.outOfStockCount}` : '—'}
            </div>
            <span className="text-[10px] text-slate-400">Cảnh báo tồn kho</span>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Giá trị tồn kho
            </span>
            <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono truncate">
              {summary?.totalValue
                ? `${summary.totalValue.toLocaleString('vi-VN')} ₫`
                : '—'}
            </div>
            <span className="text-[10px] text-slate-400">Theo giá vốn</span>
          </div>
        </div>

        {/* Capacity utilization */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Tỷ lệ lấp đầy sức chứa kho
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {currentQty.toLocaleString('vi-VN')} / {capacity.toLocaleString('vi-VN')} ({utilization}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                utilization >= 90
                  ? 'bg-rose-500'
                  : utilization >= 70
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, utilization)}%` }}
            />
          </div>
        </div>

        {/* Contact details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Quản lý & liên hệ
            </div>
            <div className="flex items-center gap-2">
              <Icons.User size={14} className="text-slate-400" />
              <span>
                Trưởng kho: <strong>{displayManager || 'Chưa gán'}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Icons.Phone size={14} className="text-slate-400" />
              <span>{displayPhone || 'Chưa có SĐT'}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Địa chỉ & thời gian
            </div>
            <div className="flex items-start gap-2">
              <Icons.MapPin size={14} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{displayAddress || 'Chưa cập nhật địa chỉ'}</span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              Ngày tạo: {detail?.createdAt ? new Date(detail.createdAt).toLocaleDateString('vi-VN') : warehouse.createdAt}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
