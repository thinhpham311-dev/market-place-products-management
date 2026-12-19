'use client';

import React, { useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { transferStockBetweenWarehouses } from '@/store/slices/productsSlice';
import { showToast, showErrorToast } from '@/store/slices/uiSlice';
import { Product } from '@/types/product';
import { StockTransfer } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

interface TransferLineRow {
  rowId: string;
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  note: string;
}

interface StockTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  defaultProductId?: string;
  defaultSourceWarehouseId?: string;
  onCreated?: (transfer?: StockTransfer | null) => void;
}

export const StockTransferModal: React.FC<StockTransferModalProps> = ({
  isOpen,
  onClose,
  products,
  defaultProductId,
  defaultSourceWarehouseId,
  onCreated,
}) => {
  if (!isOpen) return null;

  return (
    <StockTransferModalInner
      key={`${defaultProductId || 'none'}-${defaultSourceWarehouseId || 'default'}`}
      onClose={onClose}
      products={products}
      defaultProductId={defaultProductId}
      defaultSourceWarehouseId={defaultSourceWarehouseId}
      onCreated={onCreated}
    />
  );
};

const StockTransferModalInner: React.FC<Omit<StockTransferModalProps, 'isOpen'>> = ({
  onClose,
  products,
  defaultProductId,
  defaultSourceWarehouseId,
  onCreated,
}) => {
  const dispatch = useAppDispatch();
  const { shops, warehouses, activeShopId } = useAppSelector((s) => s.scope);
  const user = useAppSelector((s) => s.auth.user);

  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.status === 'ACTIVE'),
    [warehouses],
  );

  const initialFromWh =
    (defaultSourceWarehouseId && defaultSourceWarehouseId !== 'all'
      ? defaultSourceWarehouseId
      : '') ||
    activeWarehouses[0]?.id ||
    warehouses[0]?.id ||
    '';
  const initialToWh =
    activeWarehouses.find((w) => w.id !== initialFromWh)?.id ||
    warehouses.find((w) => w.id !== initialFromWh)?.id ||
    '';

  const [fromWhId, setFromWhId] = useState<string>(initialFromWh);
  const [toWhId, setToWhId] = useState<string>(initialToWh);
  const [reason, setReason] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const buildRow = (prod?: Product): TransferLineRow => ({
    rowId: `tr-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: prod?.id || '',
    sku: prod?.sku || '',
    productName: prod?.name || '',
    quantity: 1,
    note: '',
  });

  const initialProduct =
    products.find((p) => p.id === defaultProductId) || products[0];

  const [rows, setRows] = useState<TransferLineRow[]>(() => [buildRow(initialProduct)]);

  const getWhStock = (p: Product | undefined, whId: string): number => {
    if (!p) return 0;
    if (p.warehouseStock && typeof p.warehouseStock[whId] === 'number') {
      return p.warehouseStock[whId];
    }
    if (whId === 'wh-a1') return Math.round(p.stock * 0.5);
    if (whId === 'wh-a2') return Math.round(p.stock * 0.3);
    if (whId === 'wh-b1') {
      return Math.max(0, p.stock - Math.round(p.stock * 0.5) - Math.round(p.stock * 0.3));
    }
    return Math.max(0, Math.round(p.stock / Math.max(1, activeWarehouses.length)));
  };

  const handleProductSelect = (rowId: string, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              productId,
              sku: prod?.sku || r.sku,
              productName: prod?.name || r.productName,
              quantity: 1,
            }
          : r,
      ),
    );
  };

  const handleAddRow = () => {
    const usedIds = new Set(rows.map((r) => r.productId));
    const nextProd = products.find((p) => !usedIds.has(p.id)) || products[0];
    setRows((prev) => [...prev, buildRow(nextProd)]);
  };

  const handleRemoveRow = (rowId: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const totalQty = rows.reduce((sum, r) => sum + Math.max(0, Number(r.quantity) || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromWhId || !toWhId) {
      dispatch(showErrorToast('Vui lòng chọn đầy đủ kho xuất và kho nhập.'));
      return;
    }
    if (fromWhId === toWhId) {
      dispatch(showErrorToast('Kho xuất và kho nhập phải khác nhau.'));
      return;
    }

    const validRows = rows.filter((r) => (r.sku.trim() || r.productId.trim()) && r.quantity > 0);
    if (validRows.length === 0) {
      dispatch(showErrorToast('Vui lòng chọn ít nhất 1 sản phẩm có số lượng > 0.'));
      return;
    }

    const sourceWh = warehouses.find((w) => w.id === fromWhId);
    const destWh = warehouses.find((w) => w.id === toWhId);
    const resolvedShopId =
      sourceWh?.shopId ||
      (activeShopId !== 'all' ? activeShopId : shops[0]?.id) ||
      '';

    setIsSubmitting(true);
    let createdTransfer: StockTransfer | null = null;
    let apiSynced = false;

    try {
      createdTransfer = await WarehouseService.createStockTransfer({
        shopId: resolvedShopId,
        fromWarehouseId: fromWhId,
        toWarehouseId: toWhId,
        items: validRows.map((r) => ({
          productId: r.productId || undefined,
          sku: r.sku.trim() || undefined,
          productName: r.productName.trim() || undefined,
          quantity: Number(r.quantity),
          note: r.note.trim() || undefined,
        })),
        reason:
          reason.trim() ||
          `Điều chuyển hàng từ ${sourceWh?.code || fromWhId} sang ${destWh?.code || toWhId}`,
        note: note.trim() || undefined,
      });
      apiSynced = true;
    } catch (err) {
      dispatch(
        showErrorToast(
          `API điều chuyển kho chưa phản hồi (${getApiErrorMessage(err)}). Đã lưu tạm vào dữ liệu cục bộ.`,
        ),
      );
    }

    // Sync local Redux inventory state for matched products
    for (const r of validRows) {
      if (!r.productId) continue;
      dispatch(
        transferStockBetweenWarehouses({
          productId: r.productId,
          fromWarehouseId: fromWhId,
          fromWarehouseName: sourceWh?.name || fromWhId,
          toWarehouseId: toWhId,
          toWarehouseName: destWh?.name || toWhId,
          quantity: Number(r.quantity),
          reason:
            reason.trim() ||
            `Điều chuyển hàng từ ${sourceWh?.code || fromWhId} sang ${destWh?.code || toWhId}`,
          staffName: user?.userName || 'Warehouse Manager',
        }),
      );
    }

    if (apiSynced) {
      dispatch(
        showToast(
          `Đã tạo phiếu điều chuyển${createdTransfer?.code ? ` ${createdTransfer.code}` : ''} (${totalQty} đơn vị) từ ${sourceWh?.code} sang ${destWh?.code}!`,
        ),
      );
    }

    setIsSubmitting(false);
    onCreated?.(createdTransfer);
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Tạo Phiếu Điều Chuyển Kho (Stock Transfer)"
      description="Luân chuyển một hoặc nhiều SKU giữa các kho hàng (POST /transfers) theo quy trình PENDING → IN_TRANSIT → COMPLETED."
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Source & Dest Warehouse */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kho xuất hàng (Source) *
            </label>
            <select
              value={fromWhId}
              onChange={(e) => {
                const newFrom = e.target.value;
                setFromWhId(newFrom);
                if (newFrom === toWhId) {
                  const alt = activeWarehouses.find((w) => w.id !== newFrom);
                  if (alt) setToWhId(alt.id);
                }
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            >
              {activeWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.code}] {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kho nhận hàng (Destination) *
            </label>
            <select
              value={toWhId}
              onChange={(e) => setToWhId(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            >
              {activeWarehouses
                .filter((w) => w.id !== fromWhId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Multi-SKU Transfer Rows */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800 dark:text-slate-200">
              Danh sách sản phẩm điều chuyển ({rows.length})
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Icons.Plus size={13} />}
              onClick={handleAddRow}
            >
              Thêm SKU
            </Button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
            {rows.map((row, idx) => {
              const matchedProd = products.find((p) => p.id === row.productId);
              const available = getWhStock(matchedProd, fromWhId);
              return (
                <div
                  key={row.rowId}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <select
                      value={row.productId}
                      onChange={(e) => handleProductSelect(row.rowId, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
                    >
                      <option value="">-- Chọn sản phẩm hoặc nhập SKU --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.sku}] {p.name} — Kho xuất: {getWhStock(p, fromWhId)}
                        </option>
                      ))}
                    </select>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.rowId)}
                        className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Icons.Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="block text-[10px] text-slate-400 mb-0.5">Mã SKU *</span>
                      <input
                        type="text"
                        required
                        value={row.sku}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId ? { ...r, sku: e.target.value } : r,
                            ),
                          )
                        }
                        className="w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400 mb-0.5">
                        SL Chuyển * {matchedProd ? `(Khả dụng: ${available})` : ''}
                      </span>
                      <input
                        type="number"
                        min={1}
                        required
                        value={row.quantity}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId
                                ? { ...r, quantity: Math.max(1, Number(e.target.value) || 1) }
                                : r,
                            ),
                          )
                        }
                        className="w-full px-2.5 py-1.5 font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400 mb-0.5">Ghi chú dòng</span>
                      <input
                        type="text"
                        value={row.note}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId ? { ...r, note: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Đóng thùng..."
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reason & Note */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Lý do điều chuyển
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Bù hàng cho chi nhánh Cầu Giấy"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ghi chú vận chuyển
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Giao trước 17h, xe tải nội bộ..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
          <div className="text-slate-500">
            Tổng chuyển:{' '}
            <strong className="text-indigo-600 dark:text-indigo-400 font-mono">
              {totalQty} đơn vị
            </strong>{' '}
            ({rows.length} SKU)
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={totalQty <= 0 || fromWhId === toWhId}
              leftIcon={<Icons.Boxes size={15} />}
            >
              Tạo Phiếu Chuyển Kho
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
