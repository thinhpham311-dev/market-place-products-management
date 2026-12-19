'use client';

import React, { useEffect, useState } from 'react';
import { useAppDispatch } from '@/store/hooks';
import { showErrorToast, showToast } from '@/store/slices/uiSlice';
import { StockTransfer, TransferStatus } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useWarehousePermissions } from '@/lib/auth/permissions';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

interface TransferDetailModalProps {
  isOpen: boolean;
  transferId: string | null;
  initialTransfer?: StockTransfer | null;
  onClose: () => void;
  onUpdated?: (updated: StockTransfer | null) => void;
}

const STATUS_META: Record<
  TransferStatus,
  { label: string; variant: 'warning' | 'info' | 'success' | 'danger' }
> = {
  PENDING: { label: 'Chờ xuất kho', variant: 'warning' },
  IN_TRANSIT: { label: 'Đang vận chuyển', variant: 'info' },
  COMPLETED: { label: 'Đã nhận hàng', variant: 'success' },
  CANCELLED: { label: 'Đã hủy', variant: 'danger' },
};

export const TransferDetailModal: React.FC<TransferDetailModalProps> = ({
  isOpen,
  transferId,
  initialTransfer,
  onClose,
  onUpdated,
}) => {
  const dispatch = useAppDispatch();
  const perms = useWarehousePermissions();

  const [transfer, setTransfer] = useState<StockTransfer | null>(initialTransfer || null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<'dispatch' | 'receive' | 'cancel' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (!isOpen || !transferId) return;
    let active = true;

    const loadDetail = async () => {
      setLoading(true);
      setErrorMsg(null);
      setShowCancelForm(false);
      setCancelReason('');
      if (initialTransfer) setTransfer(initialTransfer);
      try {
        const fetched = await WarehouseService.getTransferById(transferId);
        if (active && fetched) {
          setTransfer(fetched);
        }
      } catch (err) {
        if (active && !initialTransfer) {
          setErrorMsg(getApiErrorMessage(err));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDetail();
    return () => {
      active = false;
    };
  }, [isOpen, transferId, initialTransfer]);

  const handleDispatch = async () => {
    if (!transfer) return;
    setActionLoading('dispatch');
    try {
      const updated = await WarehouseService.dispatchStockTransfer(transfer.id);
      const next: StockTransfer = updated || {
        ...transfer,
        status: 'IN_TRANSIT',
        dispatchedAt: new Date().toISOString(),
      };
      setTransfer(next);
      dispatch(showToast(`Đã xác nhận xuất chuyển kho cho phiếu ${transfer.code}!`));
      onUpdated?.(next);
    } catch (err) {
      dispatch(showErrorToast(getApiErrorMessage(err)));
    } finally {
      setActionLoading(null);
    }
  };

  const handleReceive = async () => {
    if (!transfer) return;
    setActionLoading('receive');
    try {
      const updated = await WarehouseService.receiveStockTransfer(transfer.id);
      const next: StockTransfer = updated || {
        ...transfer,
        status: 'COMPLETED',
        receivedAt: new Date().toISOString(),
      };
      setTransfer(next);
      dispatch(showToast(`Đã xác nhận nhận hàng hoàn tất cho phiếu ${transfer.code}!`));
      onUpdated?.(next);
    } catch (err) {
      dispatch(showErrorToast(getApiErrorMessage(err)));
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancel = async () => {
    if (!transfer) return;
    setActionLoading('cancel');
    try {
      const updated = await WarehouseService.cancelStockTransfer(transfer.id, {
        reason: cancelReason.trim() || undefined,
        cancelReason: cancelReason.trim() || undefined,
      });
      const next: StockTransfer = updated || {
        ...transfer,
        status: 'CANCELLED',
        cancelReason: cancelReason.trim() || undefined,
        cancelledAt: new Date().toISOString(),
      };
      setTransfer(next);
      setShowCancelForm(false);
      dispatch(showToast(`Đã hủy phiếu điều chuyển ${transfer.code}.`));
      onUpdated?.(next);
    } catch (err) {
      dispatch(showErrorToast(getApiErrorMessage(err)));
    } finally {
      setActionLoading(null);
    }
  };

  const statusMeta = transfer ? STATUS_META[transfer.status] : null;
  const currentStep =
    !transfer || transfer.status === 'PENDING'
      ? 1
      : transfer.status === 'IN_TRANSIT'
      ? 2
      : transfer.status === 'COMPLETED'
      ? 3
      : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={transfer ? `Phiếu điều chuyển ${transfer.code}` : 'Chi tiết điều chuyển kho'}
      description="Theo dõi luồng xuất chuyển (Dispatch) → nhận hàng (Receive) hoặc hủy phiếu."
      maxWidth="3xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex flex-wrap items-center gap-2">
            {transfer && perms.canOperateTransfer && transfer.status === 'PENDING' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={actionLoading === 'dispatch'}
                leftIcon={<Icons.Send size={14} />}
                onClick={() => void handleDispatch()}
              >
                Xuất chuyển (Dispatch)
              </Button>
            )}

            {transfer && perms.canOperateTransfer && transfer.status === 'IN_TRANSIT' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={actionLoading === 'receive'}
                leftIcon={<Icons.CheckCircle2 size={14} />}
                onClick={() => void handleReceive()}
              >
                Xác nhận Nhận hàng (Receive)
              </Button>
            )}

            {transfer &&
              perms.canOperateTransfer &&
              (transfer.status === 'PENDING' || transfer.status === 'IN_TRANSIT') && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => setShowCancelForm((v) => !v)}
                  leftIcon={<Icons.X size={14} />}
                >
                  Hủy phiếu
                </Button>
              )}
          </div>

          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </div>
      }
    >
      {loading && !transfer ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          Đang tải chi tiết phiếu điều chuyển...
        </div>
      ) : errorMsg && !transfer ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <Icons.AlertCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : transfer ? (
        <div className="space-y-5 text-xs">
          {/* Status header */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {transfer.code}
                </span>
                {statusMeta && <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>}
              </div>
              <p className="text-[11px] text-slate-400 font-mono mt-0.5">ID: {transfer.id}</p>
            </div>

            <div className="text-right text-[11px] text-slate-500">
              <div>
                Tạo lúc:{' '}
                <strong className="font-mono text-slate-700 dark:text-slate-200">
                  {new Date(transfer.createdAt).toLocaleString('vi-VN')}
                </strong>
              </div>
              {transfer.createdBy && <div>Người tạo: {transfer.createdBy}</div>}
            </div>
          </div>

          {/* 3-step progress bar */}
          {transfer.status !== 'CANCELLED' ? (
            <div className="grid grid-cols-3 gap-2">
              {[
                { step: 1, label: '1. Tạo yêu cầu', sub: 'PENDING', time: transfer.createdAt },
                {
                  step: 2,
                  label: '2. Đã xuất chuyển',
                  sub: 'IN_TRANSIT',
                  time: transfer.dispatchedAt,
                },
                {
                  step: 3,
                  label: '3. Đã nhận hàng',
                  sub: 'COMPLETED',
                  time: transfer.receivedAt,
                },
              ].map((s) => {
                const done = currentStep >= s.step;
                return (
                  <div
                    key={s.step}
                    className={`p-3 rounded-xl border ${
                      done
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60'
                    }`}
                  >
                    <div className="font-bold text-slate-800 dark:text-slate-200">{s.label}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      {s.time ? new Date(s.time).toLocaleString('vi-VN') : s.sub}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300">
              <div className="font-bold">Phiếu điều chuyển đã bị hủy</div>
              {transfer.cancelReason && (
                <div className="text-[11px] mt-0.5">Lý do: {transfer.cancelReason}</div>
              )}
              {transfer.cancelledAt && (
                <div className="text-[10px] font-mono mt-0.5">
                  Thời gian: {new Date(transfer.cancelledAt).toLocaleString('vi-VN')}
                </div>
              )}
            </div>
          )}

          {/* Cancel inline confirmation */}
          {showCancelForm && (
            <div className="p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-2.5">
              <label className="block font-bold text-rose-700 dark:text-rose-300">
                Nhập lý do hủy phiếu điều chuyển (tuỳ chọn)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="VD: Thay đổi kế hoạch phân bổ hàng..."
                  className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-lg outline-none"
                />
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  isLoading={actionLoading === 'cancel'}
                  onClick={() => void handleCancel()}
                >
                  Xác nhận Hủy
                </Button>
              </div>
            </div>
          )}

          {/* Route Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Kho xuất hàng (Source)
              </div>
              <div className="font-bold text-slate-900 dark:text-white mt-1">
                {transfer.fromWarehouseName || transfer.fromWarehouseId}
              </div>
              {transfer.fromWarehouseCode && (
                <div className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                  {transfer.fromWarehouseCode}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Kho nhận hàng (Destination)
              </div>
              <div className="font-bold text-slate-900 dark:text-white mt-1">
                {transfer.toWarehouseName || transfer.toWarehouseId}
              </div>
              {transfer.toWarehouseCode && (
                <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {transfer.toWarehouseCode}
                </div>
              )}
            </div>
          </div>

          {(transfer.reason || transfer.note) && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
              {transfer.reason && (
                <div>
                  Lý do: <strong className="text-slate-800 dark:text-slate-200">{transfer.reason}</strong>
                </div>
              )}
              {transfer.note && (
                <div className="text-slate-500 dark:text-slate-400">Ghi chú: {transfer.note}</div>
              )}
            </div>
          )}

          {/* Items table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">#</th>
                  <th className="py-2.5 px-3 font-semibold">Sản phẩm / SKU</th>
                  <th className="py-2.5 px-3 font-semibold text-right">SL Yêu cầu</th>
                  <th className="py-2.5 px-3 font-semibold text-right">SL Đã nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transfer.items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      Không có danh sách sản phẩm trong phiếu điều chuyển.
                    </td>
                  </tr>
                ) : (
                  transfer.items.map((item, idx) => (
                    <tr key={`${item.sku}-${idx}`}>
                      <td className="py-2.5 px-3 text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.productName || item.sku}
                        </div>
                        <div className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                          {item.sku}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                        {item.receivedQuantity ?? (transfer.status === 'COMPLETED' ? item.quantity : '—')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Modal>
  );
};
