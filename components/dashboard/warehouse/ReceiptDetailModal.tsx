'use client';

import React, { useEffect, useState } from 'react';
import { ReceiptType, WarehouseReceipt } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

interface ReceiptDetailModalProps {
  isOpen: boolean;
  receiptId: string | null;
  initialReceipt?: WarehouseReceipt | null;
  onClose: () => void;
}

const RECEIPT_TYPE_META: Record<
  ReceiptType,
  { label: string; variant: 'success' | 'danger' | 'purple' }
> = {
  INBOUND: { label: 'Phiếu Nhập kho', variant: 'success' },
  OUTBOUND: { label: 'Phiếu Xuất kho', variant: 'danger' },
  ADJUSTMENT: { label: 'Phiếu Kiểm kê / Cân bằng', variant: 'purple' },
};

export const ReceiptDetailModal: React.FC<ReceiptDetailModalProps> = ({
  isOpen,
  receiptId,
  initialReceipt,
  onClose,
}) => {
  const [receipt, setReceipt] = useState<WarehouseReceipt | null>(initialReceipt || null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !receiptId) return;
    let active = true;

    const loadDetail = async () => {
      setLoading(true);
      setErrorMsg(null);
      if (initialReceipt) setReceipt(initialReceipt);
      try {
        const fetched = await WarehouseService.getReceiptById(receiptId);
        if (active && fetched) {
          setReceipt(fetched);
        }
      } catch (err) {
        if (active && !initialReceipt) {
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
  }, [isOpen, receiptId, initialReceipt]);

  const typeMeta = receipt ? RECEIPT_TYPE_META[receipt.type] : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={receipt ? `Chi tiết phiếu ${receipt.code}` : 'Chi tiết Phiếu kho'}
      description="Thông tin chứng từ nhập/xuất/kiểm kê theo thời gian thực từ API."
      maxWidth="3xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Icons.Printer size={14} />}
            onClick={() => window.print()}
            disabled={!receipt}
          >
            In phiếu
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      {loading && !receipt ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          Đang tải chi tiết phiếu kho...
        </div>
      ) : errorMsg && !receipt ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <Icons.AlertCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : receipt ? (
        <div className="space-y-5 text-xs">
          {/* Header summary */}
          <div className="flex flex-wrap items-start justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {receipt.code}
                </span>
                {typeMeta && <Badge variant={typeMeta.variant}>{typeMeta.label}</Badge>}
                <Badge variant="info">{receipt.status}</Badge>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mã hệ thống: <span className="font-mono">{receipt.id}</span>
              </p>
            </div>

            <div className="text-right text-[11px] text-slate-500 space-y-0.5">
              <div>
                Ngày tạo:{' '}
                <strong className="text-slate-700 dark:text-slate-200 font-mono">
                  {new Date(receipt.createdAt).toLocaleString('vi-VN')}
                </strong>
              </div>
              {receipt.createdBy && (
                <div>
                  Người lập:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {receipt.createdBy}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* Metadata grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Thông tin kho & đối tác
              </div>
              <div>
                Kho hàng:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {receipt.warehouseName || receipt.warehouseId}
                </strong>
              </div>
              {receipt.supplierName && (
                <div>
                  Nhà cung cấp:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {receipt.supplierName}
                  </strong>
                </div>
              )}
              {receipt.destination && (
                <div>
                  Đơn vị nhận:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {receipt.destination}
                  </strong>
                </div>
              )}
              {receipt.referenceCode && (
                <div>
                  Chứng từ tham chiếu:{' '}
                  <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    {receipt.referenceCode}
                  </span>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Lý do & ghi chú
              </div>
              <div>
                Lý do:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {receipt.reason || '—'}
                </strong>
              </div>
              <div>
                Ghi chú:{' '}
                <span className="text-slate-600 dark:text-slate-300">
                  {receipt.note || 'Không có ghi chú'}
                </span>
              </div>
            </div>
          </div>

          {/* Line items table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">#</th>
                    <th className="py-2.5 px-3 font-semibold">SKU / Sản phẩm</th>
                    {receipt.type === 'ADJUSTMENT' ? (
                      <>
                        <th className="py-2.5 px-3 font-semibold text-right">Tồn hệ thống</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Thực tế</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Chênh lệch</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2.5 px-3 font-semibold text-right">Số lượng</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Đơn giá</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Thành tiền</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receipt.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Phiếu không có danh sách chi tiết sản phẩm.
                      </td>
                    </tr>
                  ) : (
                    receipt.items.map((item, idx) => {
                      const diff = item.variance ?? item.quantity;
                      return (
                        <tr key={`${item.sku}-${idx}`}>
                          <td className="py-2.5 px-3 text-slate-400">{idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.productName || item.sku}
                            </div>
                            <div className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                              {item.sku}
                            </div>
                            {item.note && (
                              <div className="text-[10px] text-slate-400 mt-0.5">{item.note}</div>
                            )}
                          </td>
                          {receipt.type === 'ADJUSTMENT' ? (
                            <>
                              <td className="py-2.5 px-3 text-right font-mono">
                                {item.systemQuantity ?? '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold">
                                {item.actualQuantity ?? '—'}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono font-bold ${
                                  diff > 0
                                    ? 'text-emerald-600'
                                    : diff < 0
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                                }`}
                              >
                                {diff > 0 ? `+${diff}` : diff}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-2.5 px-3 text-right font-mono font-bold">
                                {item.quantity.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                                {item.unitCost
                                  ? `${item.unitCost.toLocaleString('vi-VN')} ₫`
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold">
                                {item.unitCost
                                  ? `${(item.quantity * item.unitCost).toLocaleString('vi-VN')} ₫`
                                  : '—'}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60">
            <span>
              Tổng số mặt hàng: <strong>{receipt.totalItems || receipt.items.length}</strong>
            </span>
            <span>
              Tổng số lượng: <strong className="font-mono">{receipt.totalQuantity}</strong>
            </span>
            {receipt.totalValue ? (
              <span>
                Tổng giá trị:{' '}
                <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                  {receipt.totalValue.toLocaleString('vi-VN')} ₫
                </strong>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );
};
