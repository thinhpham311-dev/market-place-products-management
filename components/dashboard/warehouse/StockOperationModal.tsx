'use client';

import React, { useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { adjustStock } from '@/store/slices/productsSlice';
import { showErrorToast, showToast } from '@/store/slices/uiSlice';
import { Product } from '@/types/product';
import { ReceiptType, WarehouseReceipt } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useWarehousePermissions } from '@/lib/auth/permissions';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

interface OperationRow {
  rowId: string;
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  systemQuantity: number;
  actualQuantity: number;
  unitCost: number;
  note: string;
}

interface StockOperationModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultType?: ReceiptType;
  defaultWarehouseId?: string;
  defaultProduct?: Product;
  products: Product[];
  onSuccess?: (receipt?: WarehouseReceipt | null) => void;
}

function getWarehouseScopedStock(p: Product | undefined, whId: string): number {
  if (!p) return 0;
  if (p.warehouseStock && typeof p.warehouseStock[whId] === 'number') {
    return p.warehouseStock[whId];
  }
  if (whId === 'wh-a1') return Math.round(p.stock * 0.5);
  if (whId === 'wh-a2') return Math.round(p.stock * 0.3);
  if (whId === 'wh-b1') {
    return Math.max(0, p.stock - Math.round(p.stock * 0.5) - Math.round(p.stock * 0.3));
  }
  return p.stock;
}

export const StockOperationModal: React.FC<StockOperationModalProps> = ({
  isOpen,
  onClose,
  defaultType = 'INBOUND',
  defaultWarehouseId,
  defaultProduct,
  products,
  onSuccess,
}) => {
  if (!isOpen) return null;

  return (
    <StockOperationModalInner
      key={`${defaultType}-${defaultWarehouseId || 'default'}-${defaultProduct?.id || 'none'}`}
      onClose={onClose}
      defaultType={defaultType}
      defaultWarehouseId={defaultWarehouseId}
      defaultProduct={defaultProduct}
      products={products}
      onSuccess={onSuccess}
    />
  );
};

const StockOperationModalInner: React.FC<
  Omit<StockOperationModalProps, 'isOpen'>
> = ({
  onClose,
  defaultType = 'INBOUND',
  defaultWarehouseId,
  defaultProduct,
  products,
  onSuccess,
}) => {
  const dispatch = useAppDispatch();
  const { warehouses } = useAppSelector((s) => s.scope);
  const perms = useWarehousePermissions();

  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.status === 'ACTIVE'),
    [warehouses],
  );

  const initialWhId =
    (defaultWarehouseId && defaultWarehouseId !== 'all' ? defaultWarehouseId : '') ||
    activeWarehouses[0]?.id ||
    warehouses[0]?.id ||
    '';

  const allowedInitialType: ReceiptType =
    defaultType === 'OUTBOUND' && !perms.canCreateOutbound
      ? 'INBOUND'
      : defaultType === 'ADJUSTMENT' && !perms.canCreateAdjustment
      ? 'INBOUND'
      : defaultType;

  const [operationType, setOperationType] = useState<ReceiptType>(allowedInitialType);
  const [warehouseId, setWarehouseId] = useState<string>(initialWhId);
  const [supplierName, setSupplierName] = useState('');
  const [destination, setDestination] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [reason, setReason] = useState(
    allowedInitialType === 'INBOUND'
      ? 'Nhập hàng từ nhà cung cấp'
      : allowedInitialType === 'OUTBOUND'
      ? 'Xuất kho theo yêu cầu'
      : 'Kiểm kê định kỳ và cân bằng tồn kho',
  );
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const buildRow = (product?: Product, whId = initialWhId): OperationRow => {
    const sysStock = getWarehouseScopedStock(product, whId);
    return {
      rowId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: product?.id || '',
      sku: product?.sku || '',
      productName: product?.name || '',
      quantity: 10,
      systemQuantity: sysStock,
      actualQuantity: sysStock,
      unitCost: product?.costPrice || product?.price || 0,
      note: '',
    };
  };

  const [rows, setRows] = useState<OperationRow[]>(() => [
    buildRow(defaultProduct || products[0], initialWhId),
  ]);

  const handleModeChange = (nextMode: ReceiptType) => {
    if (nextMode === 'OUTBOUND' && !perms.canCreateOutbound) return;
    if (nextMode === 'ADJUSTMENT' && !perms.canCreateAdjustment) return;
    setOperationType(nextMode);
    if (nextMode === 'INBOUND') {
      setReason('Nhập hàng từ nhà cung cấp');
    } else if (nextMode === 'OUTBOUND') {
      setReason('Xuất kho theo đơn / yêu cầu');
    } else {
      setReason('Kiểm kê định kỳ và cân bằng tồn kho');
    }
  };

  const handleWarehouseChange = (nextWhId: string) => {
    setWarehouseId(nextWhId);
    setRows((prev) =>
      prev.map((r) => {
        const prod = products.find((p) => p.id === r.productId);
        if (!prod) return r;
        const sysStock = getWarehouseScopedStock(prod, nextWhId);
        return { ...r, systemQuantity: sysStock, actualQuantity: sysStock };
      }),
    );
  };

  const handleProductSelect = (rowId: string, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    const sysStock = getWarehouseScopedStock(prod, warehouseId);
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              productId,
              sku: prod?.sku || r.sku,
              productName: prod?.name || r.productName,
              systemQuantity: sysStock,
              actualQuantity: sysStock,
              unitCost: prod?.costPrice || prod?.price || 0,
            }
          : r,
      ),
    );
  };

  const updateRow = (rowId: string, patch: Partial<OperationRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const handleAddRow = () => {
    const usedIds = new Set(rows.map((r) => r.productId));
    const nextProduct = products.find((p) => !usedIds.has(p.id)) || products[0];
    setRows((prev) => [...prev, buildRow(nextProduct, warehouseId)]);
  };

  const handleRemoveRow = (rowId: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const totalUnits = useMemo(() => {
    if (operationType === 'ADJUSTMENT') {
      return rows.reduce(
        (sum, r) => sum + (r.actualQuantity - r.systemQuantity),
        0,
      );
    }
    return rows.reduce((sum, r) => sum + Math.max(0, Number(r.quantity) || 0), 0);
  }, [operationType, rows]);

  const totalCostValue = useMemo(() => {
    if (operationType !== 'INBOUND') return 0;
    return rows.reduce(
      (sum, r) => sum + Math.max(0, Number(r.quantity) || 0) * Math.max(0, Number(r.unitCost) || 0),
      0,
    );
  }, [operationType, rows]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warehouseId) {
      dispatch(showErrorToast('Vui lòng chọn kho hàng thực hiện.'));
      return;
    }

    const validRows = rows.filter((r) => (r.sku.trim() || r.productId.trim()));
    if (validRows.length === 0) {
      dispatch(showErrorToast('Vui lòng thêm ít nhất 1 sản phẩm / SKU.'));
      return;
    }

    if (operationType !== 'ADJUSTMENT') {
      const invalidQty = validRows.some((r) => !r.quantity || r.quantity <= 0);
      if (invalidQty) {
        dispatch(showErrorToast('Số lượng sản phẩm phải lớn hơn 0.'));
        return;
      }
    } else if (!reason.trim()) {
      dispatch(showErrorToast('Vui lòng nhập lý do kiểm kê / cân bằng kho.'));
      return;
    }

    setIsSubmitting(true);
    let createdReceipt: WarehouseReceipt | null = null;
    let apiSynced = false;

    try {
      if (operationType === 'INBOUND') {
        createdReceipt = await WarehouseService.createInboundReceipt(warehouseId, {
          items: validRows.map((r) => ({
            productId: r.productId || undefined,
            sku: r.sku.trim() || undefined,
            productName: r.productName.trim() || undefined,
            quantity: Number(r.quantity),
            unitCost: r.unitCost > 0 ? Number(r.unitCost) : undefined,
            note: r.note.trim() || undefined,
          })),
          supplierName: supplierName.trim() || undefined,
          referenceCode: referenceCode.trim() || undefined,
          reason: reason.trim() || undefined,
          note: note.trim() || undefined,
        });
      } else if (operationType === 'OUTBOUND') {
        createdReceipt = await WarehouseService.createOutboundReceipt(warehouseId, {
          items: validRows.map((r) => ({
            productId: r.productId || undefined,
            sku: r.sku.trim() || undefined,
            productName: r.productName.trim() || undefined,
            quantity: Number(r.quantity),
            note: r.note.trim() || undefined,
          })),
          destination: destination.trim() || undefined,
          referenceCode: referenceCode.trim() || undefined,
          reason: reason.trim() || undefined,
          note: note.trim() || undefined,
        });
      } else {
        createdReceipt = await WarehouseService.createStockAdjustment(warehouseId, {
          items: validRows.map((r) => ({
            productId: r.productId || undefined,
            sku: r.sku.trim() || undefined,
            productName: r.productName.trim() || undefined,
            systemQuantity: Number(r.systemQuantity),
            actualQuantity: Number(r.actualQuantity),
            quantityChange: Number(r.actualQuantity) - Number(r.systemQuantity),
            note: r.note.trim() || undefined,
          })),
          reason: reason.trim(),
          note: note.trim() || undefined,
        });
      }
      apiSynced = true;
    } catch (err) {
      const msg = getApiErrorMessage(err);
      dispatch(
        showErrorToast(
          `API kho chưa phản hồi (${msg}). Đã đồng bộ cập nhật tạm thời vào giao diện cục bộ.`,
        ),
      );
    }

    // Sync local Redux inventory state for matched products
    const targetWh = warehouses.find((w) => w.id === warehouseId);
    for (const r of validRows) {
      if (!r.productId) continue;
      const delta =
        operationType === 'INBOUND'
          ? Number(r.quantity)
          : operationType === 'OUTBOUND'
          ? -Number(r.quantity)
          : Number(r.actualQuantity) - Number(r.systemQuantity);
      if (delta !== 0) {
        dispatch(
          adjustStock({
            productId: r.productId,
            delta,
            type:
              operationType === 'INBOUND'
                ? 'in'
                : operationType === 'OUTBOUND'
                ? 'out'
                : 'adjustment',
            reason: `${reason.trim() || operationType}${
              targetWh ? ` [${targetWh.code}]` : ''
            }`,
          }),
        );
      }
    }

    if (apiSynced) {
      const label =
        operationType === 'INBOUND'
          ? 'Nhập kho'
          : operationType === 'OUTBOUND'
          ? 'Xuất kho'
          : 'Kiểm kê & Cân bằng kho';
      dispatch(
        showToast(
          `Đã tạo phiếu ${label}${
            createdReceipt?.code ? ` (${createdReceipt.code})` : ''
          } thành công!`,
        ),
      );
    }

    setIsSubmitting(false);
    onSuccess?.(createdReceipt);
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Nghiệp vụ Tồn kho (Nhập / Xuất / Kiểm kê)"
      description="Tạo phiếu nhập kho, xuất kho hoặc kiểm kê cân bằng tồn kho theo từng kho hàng."
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5 text-xs">
        {/* Operation Type Switcher */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => handleModeChange('INBOUND')}
            className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              operationType === 'INBOUND'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
            }`}
          >
            <Icons.Plus size={14} />
            Nhập kho (Inbound)
          </button>

          <button
            type="button"
            disabled={!perms.canCreateOutbound}
            onClick={() => handleModeChange('OUTBOUND')}
            title={
              !perms.canCreateOutbound
                ? 'Chỉ SUPER_ADMIN, SHOP_OWNER, WAREHOUSE_MANAGER được xuất kho'
                : undefined
            }
            className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all ${
              !perms.canCreateOutbound
                ? 'opacity-45 cursor-not-allowed text-slate-400'
                : operationType === 'OUTBOUND'
                ? 'bg-rose-600 text-white shadow-sm cursor-pointer'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60 cursor-pointer'
            }`}
          >
            <Icons.Minus size={14} />
            Xuất kho (Outbound)
          </button>

          <button
            type="button"
            disabled={!perms.canCreateAdjustment}
            onClick={() => handleModeChange('ADJUSTMENT')}
            title={
              !perms.canCreateAdjustment
                ? 'Chỉ SUPER_ADMIN, SHOP_OWNER, WAREHOUSE_MANAGER được kiểm kê cân bằng'
                : undefined
            }
            className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-all ${
              !perms.canCreateAdjustment
                ? 'opacity-45 cursor-not-allowed text-slate-400'
                : operationType === 'ADJUSTMENT'
                ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60 cursor-pointer'
            }`}
          >
            <Icons.Sliders size={14} />
            Kiểm kê (Audit)
          </button>
        </div>

        {/* Warehouse + Meta fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kho hàng thực hiện *
            </label>
            <select
              required
              value={warehouseId}
              onChange={(e) => handleWarehouseChange(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.code}] {w.name} {w.status === 'INACTIVE' ? '(Tạm dừng)' : ''}
                </option>
              ))}
            </select>
          </div>

          {operationType === 'INBOUND' && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nhà cung cấp / Nguồn nhập
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="VD: Công ty TNHH Phân Phối ABC"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
              />
            </div>
          )}

          {operationType === 'OUTBOUND' && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Đơn vị nhận / Nơi xuất
              </label>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="VD: Đơn hàng #ORD-2026 / Xuất hủy hỏng"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
              />
            </div>
          )}

          {operationType === 'ADJUSTMENT' && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mã đợt kiểm kê / Tham chiếu
              </label>
              <input
                type="text"
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="VD: AUDIT-2026-Q4"
                className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
              />
            </div>
          )}
        </div>

        {/* Items list */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="font-bold text-slate-800 dark:text-slate-200">
              Danh sách sản phẩm / SKU ({rows.length})
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Icons.Plus size={13} />}
              onClick={handleAddRow}
            >
              Thêm dòng SKU
            </Button>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
            {rows.map((row, idx) => {
              const variance = row.actualQuantity - row.systemQuantity;
              return (
                <div
                  key={row.rowId}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    <select
                      value={row.productId}
                      onChange={(e) => handleProductSelect(row.rowId, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
                    >
                      <option value="">-- Chọn sản phẩm hoặc nhập SKU thủ công --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.sku}] {p.name} (Tồn kho này: {getWarehouseScopedStock(p, warehouseId)})
                        </option>
                      ))}
                    </select>

                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.rowId)}
                        className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Xóa dòng"
                      >
                        <Icons.Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <span className="block text-[10px] text-slate-400 mb-0.5">Mã SKU *</span>
                      <input
                        type="text"
                        required
                        value={row.sku}
                        onChange={(e) => updateRow(row.rowId, { sku: e.target.value })}
                        placeholder="SKU-001"
                        className="w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500"
                      />
                    </div>

                    {operationType === 'ADJUSTMENT' ? (
                      <>
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-0.5">
                            Tồn hệ thống
                          </span>
                          <input
                            type="number"
                            value={row.systemQuantity}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                systemQuantity: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-0.5">
                            Tồn thực tế *
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={row.actualQuantity}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                actualQuantity: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 font-mono font-bold bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded-lg outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-0.5">
                            Chênh lệch
                          </span>
                          <div
                            className={`px-2.5 py-1.5 rounded-lg font-mono font-bold text-center border ${
                              variance > 0
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                : variance < 0
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                                : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                            }`}
                          >
                            {variance > 0 ? `+${variance}` : variance}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-0.5">
                            Số lượng *
                          </span>
                          <input
                            type="number"
                            min={1}
                            required
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                quantity: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-full px-2.5 py-1.5 font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500"
                          />
                        </div>

                        {operationType === 'INBOUND' ? (
                          <div>
                            <span className="block text-[10px] text-slate-400 mb-0.5">
                              Đơn giá nhập (₫)
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={row.unitCost}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  unitCost: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2.5 py-1.5 font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500"
                            />
                          </div>
                        ) : (
                          <div>
                            <span className="block text-[10px] text-slate-400 mb-0.5">
                              Tồn khả dụng
                            </span>
                            <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                              {row.systemQuantity} sp
                            </div>
                          </div>
                        )}

                        <div>
                          <span className="block text-[10px] text-slate-400 mb-0.5">
                            Ghi chú dòng
                          </span>
                          <input
                            type="text"
                            value={row.note}
                            onChange={(e) => updateRow(row.rowId, { note: e.target.value })}
                            placeholder="Lô / Hạn dùng..."
                            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reason & Reference */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Lý do nghiệp vụ {operationType === 'ADJUSTMENT' ? '*' : ''}
            </label>
            <input
              type="text"
              required={operationType === 'ADJUSTMENT'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Nhập lý do xuất/nhập/kiểm kê..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            />
          </div>

          {operationType !== 'ADJUSTMENT' ? (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mã chứng từ tham chiếu
              </label>
              <input
                type="text"
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="VD: PO-2026-089 / SO-123"
                className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
              />
            </div>
          ) : (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ghi chú bổ sung
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Biên bản kiểm kê, người chứng kiến..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
              />
            </div>
          )}
        </div>

        {operationType !== 'ADJUSTMENT' && (
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ghi chú phiếu
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Thông tin giao nhận, tình trạng kiện hàng..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white resize-none"
            />
          </div>
        )}

        {/* Summary footer strip */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <span>
              Tổng dòng: <strong className="text-slate-900 dark:text-white">{rows.length}</strong>
            </span>
            <span>
              {operationType === 'ADJUSTMENT' ? 'Tổng chênh lệch:' : 'Tổng số lượng:'}{' '}
              <strong
                className={
                  operationType === 'OUTBOUND' || totalUnits < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }
              >
                {operationType === 'ADJUSTMENT' && totalUnits > 0 ? `+${totalUnits}` : totalUnits}{' '}
                đơn vị
              </strong>
            </span>
            {operationType === 'INBOUND' && totalCostValue > 0 && (
              <span>
                Giá trị nhập:{' '}
                <strong className="text-indigo-600 dark:text-indigo-400">
                  {totalCostValue.toLocaleString('vi-VN')} ₫
                </strong>
              </span>
            )}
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
              leftIcon={<Icons.Check size={15} />}
            >
              {operationType === 'INBOUND'
                ? 'Xác nhận Nhập kho'
                : operationType === 'OUTBOUND'
                ? 'Xác nhận Xuất kho'
                : 'Cân bằng Tồn kho'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
