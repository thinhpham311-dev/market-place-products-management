'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { transferStockBetweenWarehouses } from '@/store/slices/productsSlice';
import { showToast, showErrorToast } from '@/store/slices/uiSlice';
import { Product } from '@/types/product';
import {
  StockTransfer,
  TransferMode,
  WarehouseInventoryItem,
} from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { getHttpErrorStatus, OBJECT_ID_REGEX } from '@/lib/utils/extract';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

export interface DefaultTransferItem {
  productId?: string;
  skuId?: string;
  sku?: string;
  productName?: string;
  availableQuantity?: number;
}

interface TransferLineRow {
  rowId: string;
  selectionKey: string;
  productId: string;
  skuId: string;
  sku: string;
  productName: string;
  quantity: number;
  note: string;
}

interface SourceOption {
  key: string;
  productId: string;
  skuId?: string;
  sku: string;
  productName: string;
  available: number;
  fromApi: boolean;
}

export interface TransferCompletedMeta {
  mode: TransferMode;
  fromWarehouseId: string;
  toWarehouseId: string;
  items: Array<{
    productId?: string;
    skuId?: string;
    sku: string;
    quantity: number;
  }>;
  transfer: StockTransfer | null;
}

interface StockTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  defaultProductId?: string;
  defaultTransferItem?: DefaultTransferItem;
  defaultSourceWarehouseId?: string;
  defaultMode?: TransferMode;
  onCreated?: (meta?: TransferCompletedMeta) => void;
}

export const StockTransferModal: React.FC<StockTransferModalProps> = ({
  isOpen,
  onClose,
  products,
  defaultProductId,
  defaultTransferItem,
  defaultSourceWarehouseId,
  defaultMode = 'standard',
  onCreated,
}) => {
  if (!isOpen) return null;

  return (
    <StockTransferModalInner
      key={`${defaultMode}-${defaultProductId || defaultTransferItem?.sku || 'none'}-${defaultSourceWarehouseId || 'default'}`}
      onClose={onClose}
      products={products}
      defaultProductId={defaultProductId}
      defaultTransferItem={defaultTransferItem}
      defaultSourceWarehouseId={defaultSourceWarehouseId}
      defaultMode={defaultMode}
      onCreated={onCreated}
    />
  );
};

const StockTransferModalInner: React.FC<Omit<StockTransferModalProps, 'isOpen'>> = ({
  onClose,
  products,
  defaultProductId,
  defaultTransferItem,
  defaultSourceWarehouseId,
  defaultMode = 'standard',
  onCreated,
}) => {
  const dispatch = useAppDispatch();
  const { shops, warehouses, activeShopId } = useAppSelector((s) => s.scope);
  const user = useAppSelector((s) => s.auth.user);

  const [mode, setMode] = useState<TransferMode>(defaultMode);
  const isQuickMode = mode === 'quick';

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
  const [submitError, setSubmitError] = useState<string | null>(null);

  const buildInitialRow = (): TransferLineRow => {
    if (defaultTransferItem) {
      return {
        rowId: `tr-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        selectionKey:
          defaultTransferItem.skuId ||
          (defaultTransferItem.productId && defaultTransferItem.sku
            ? `${defaultTransferItem.productId}::${defaultTransferItem.sku}`
            : defaultTransferItem.productId || ''),
        productId: defaultTransferItem.productId || '',
        skuId: defaultTransferItem.skuId || '',
        sku: defaultTransferItem.sku || '',
        productName: defaultTransferItem.productName || '',
        quantity: 1,
        note: '',
      };
    }
    const initialProduct = products.find((p) => p.id === defaultProductId) || products[0];
    return {
      rowId: `tr-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      selectionKey: initialProduct?.id || '',
      productId: initialProduct?.id || '',
      skuId: '',
      sku: initialProduct?.sku || '',
      productName: initialProduct?.name || '',
      quantity: 1,
      note: '',
    };
  };

  const [rows, setRows] = useState<TransferLineRow[]>(() => [buildInitialRow()]);

  // Live source warehouse inventory state keyed by warehouseId so stale items never bleed across switches
  const [sourceApiState, setSourceApiState] = useState<{
    warehouseId: string;
    items: WarehouseInventoryItem[];
    status: 'loaded' | 'error';
  } | null>(null);

  useEffect(() => {
    if (!fromWhId) return;
    let cancelled = false;

    const loadSourceInventory = async () => {
      try {
        const items = await WarehouseService.getWarehouseInventory(fromWhId, { limit: 200 });
        if (cancelled) return;

        setSourceApiState({ warehouseId: fromWhId, items, status: 'loaded' });

        const activeItems = items.filter((item) => item.quantity > 0);
        setRows((prevRows) =>
          prevRows.map((row, idx) => {
            const matched =
              activeItems.find((item) => Boolean(row.skuId) && item.skuId === row.skuId) ||
              activeItems.find((item) => Boolean(row.sku) && item.sku === row.sku) ||
              activeItems.find((item) => Boolean(row.productId) && item.productId === row.productId);

            if (matched) {
              const avail = Math.max(1, matched.availableQuantity ?? matched.quantity);
              return {
                ...row,
                selectionKey: matched.skuId || `${matched.productId}::${matched.sku}`,
                productId: matched.productId,
                skuId: matched.skuId || '',
                sku: matched.sku,
                productName: matched.productName,
                quantity: Math.min(Math.max(1, row.quantity), avail),
              };
            }

            // If this is the initial single row and doesn't exist in the selected source warehouse,
            // auto-select the first available item in this warehouse (or clear if empty).
            if (prevRows.length === 1 && idx === 0) {
              const first = activeItems[0];
              if (first) {
                return {
                  ...row,
                  selectionKey: first.skuId || `${first.productId}::${first.sku}`,
                  productId: first.productId,
                  skuId: first.skuId || '',
                  sku: first.sku,
                  productName: first.productName,
                  quantity: 1,
                };
              }
              return {
                ...row,
                selectionKey: '',
                productId: '',
                skuId: '',
                sku: '',
                productName: '',
                quantity: 1,
              };
            }

            return row;
          }),
        );
      } catch {
        if (!cancelled) {
          setSourceApiState({ warehouseId: fromWhId, items: [], status: 'error' });
        }
      }
    };

    void loadSourceInventory();
    return () => {
      cancelled = true;
    };
  }, [fromWhId]);

  const isSourceLoading = Boolean(fromWhId) && sourceApiState?.warehouseId !== fromWhId;
  const isSourceApiLoaded =
    sourceApiState?.warehouseId === fromWhId && sourceApiState.status === 'loaded';
  const sourceApiItems = useMemo(
    () => (isSourceApiLoaded ? sourceApiState.items.filter((item) => item.quantity > 0) : []),
    [isSourceApiLoaded, sourceApiState],
  );

  const getFallbackWhStock = (p: Product | undefined, whId: string): number => {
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

  const sourceOptions = useMemo<SourceOption[]>(() => {
    if (isSourceApiLoaded) {
      return sourceApiItems.map((item) => ({
        key: item.skuId || `${item.productId}::${item.sku}`,
        productId: item.productId,
        skuId: item.skuId,
        sku: item.sku,
        productName: item.productName,
        available: Math.max(0, item.availableQuantity ?? item.quantity),
        fromApi: true,
      }));
    }

    return products.map((p) => ({
      key: p.id,
      productId: p.id,
      sku: p.sku,
      productName: p.name,
      available: getFallbackWhStock(p, fromWhId),
      fromApi: false,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSourceApiLoaded, sourceApiItems, products, fromWhId, activeWarehouses.length]);

  const buildRowFromOption = (opt?: SourceOption): TransferLineRow => ({
    rowId: `tr-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    selectionKey: opt?.key || '',
    productId: opt?.productId || '',
    skuId: opt?.skuId || '',
    sku: opt?.sku || '',
    productName: opt?.productName || '',
    quantity: 1,
    note: '',
  });

  const findMatchingOption = (row: TransferLineRow): SourceOption | undefined => {
    return (
      sourceOptions.find((opt) => opt.key === row.selectionKey) ||
      sourceOptions.find((opt) => Boolean(row.skuId) && opt.skuId === row.skuId) ||
      sourceOptions.find((opt) => Boolean(row.sku) && opt.sku === row.sku) ||
      sourceOptions.find((opt) => Boolean(row.productId) && opt.productId === row.productId)
    );
  };

  const handleOptionSelect = (rowId: string, selectionKey: string) => {
    const opt = sourceOptions.find((o) => o.key === selectionKey);
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              selectionKey,
              productId: opt?.productId || '',
              skuId: opt?.skuId || '',
              sku: opt?.sku || r.sku,
              productName: opt?.productName || r.productName,
              quantity: opt ? Math.max(1, Math.min(r.quantity || 1, opt.available || 1)) : 1,
            }
          : r,
      ),
    );
  };

  const handleAddRow = () => {
    const usedKeys = new Set(rows.map((r) => findMatchingOption(r)?.key || r.selectionKey));
    const nextOpt = sourceOptions.find((o) => !usedKeys.has(o.key)) || sourceOptions[0];
    setRows((prev) => [...prev, buildRowFromOption(nextOpt)]);
  };

  const handleRemoveRow = (rowId: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const handleSourceWarehouseChange = (newFrom: string) => {
    setFromWhId(newFrom);
    if (newFrom === toWhId) {
      const alt = activeWarehouses.find((w) => w.id !== newFrom);
      if (alt) setToWhId(alt.id);
    }
  };

  const handleSwapWarehouses = () => {
    if (!fromWhId || !toWhId || fromWhId === toWhId) return;
    setFromWhId(toWhId);
    setToWhId(fromWhId);
  };

  const totalQty = rows.reduce((sum, r) => sum + Math.max(0, Number(r.quantity) || 0), 0);

  const hasOverStockError = useMemo(() => {
    if (!isSourceApiLoaded) return false;
    return rows.some((row) => {
      const matched = findMatchingOption(row);
      if (!matched) return false;
      return Number(row.quantity) > matched.available;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSourceApiLoaded, rows, sourceOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!fromWhId || !toWhId) {
      dispatch(showErrorToast('Vui lòng chọn đầy đủ kho xuất và kho nhập.'));
      return;
    }
    if (fromWhId === toWhId) {
      dispatch(showErrorToast('Kho xuất và kho nhập phải khác nhau.'));
      return;
    }

    const resolvedRows = rows
      .map((r) => {
        const matched = findMatchingOption(r);
        const rawProductId = matched?.productId || r.productId || '';
        const cleanProductId = /^prod-\d+$/.test(rawProductId) ? '' : rawProductId;
        return {
          ...r,
          productId: cleanProductId,
          skuId: matched?.skuId || r.skuId,
          sku: (matched?.sku || r.sku).trim(),
          productName: (matched?.productName || r.productName).trim(),
          available: matched?.available,
        };
      })
      .filter((r) => (r.sku || r.productId) && r.quantity > 0);

    if (resolvedRows.length === 0) {
      dispatch(showErrorToast('Vui lòng chọn ít nhất 1 sản phẩm có số lượng > 0.'));
      return;
    }

    if (isSourceApiLoaded) {
      const overRow = resolvedRows.find(
        (r) => typeof r.available === 'number' && Number(r.quantity) > r.available,
      );
      if (overRow) {
        const msg = `SKU ${overRow.sku} vượt quá số lượng khả dụng tại kho xuất (tối đa ${overRow.available}).`;
        setSubmitError(msg);
        dispatch(showErrorToast(msg));
        return;
      }
    }

    const sourceWh = warehouses.find((w) => w.id === fromWhId);
    const destWh = warehouses.find((w) => w.id === toWhId);
    const resolvedShopId =
      (sourceWh?.shopId && OBJECT_ID_REGEX.test(sourceWh.shopId) ? sourceWh.shopId : '') ||
      (activeShopId !== 'all' && OBJECT_ID_REGEX.test(activeShopId) ? activeShopId : '') ||
      (user?.id && OBJECT_ID_REGEX.test(user.id) ? user.id : '') ||
      sourceWh?.shopId ||
      (activeShopId !== 'all' ? activeShopId : shops[0]?.id) ||
      '';

    const isDemoWarehousePair =
      !OBJECT_ID_REGEX.test(fromWhId) && !OBJECT_ID_REGEX.test(toWhId);

    setIsSubmitting(true);
    let createdTransfer: StockTransfer | null = null;
    let apiSynced = false;

    const payload = {
      shopId: resolvedShopId,
      fromWarehouseId: fromWhId,
      toWarehouseId: toWhId,
      items: resolvedRows.map((r) => ({
        ...(r.productId ? { productId: r.productId } : {}),
        ...(r.skuId ? { skuId: r.skuId } : {}),
        ...(r.sku ? { sku: r.sku } : {}),
        ...(r.productName ? { productName: r.productName } : {}),
        quantity: Number(r.quantity),
        ...(r.note.trim() ? { note: r.note.trim() } : {}),
      })),
      reason:
        reason.trim() ||
        `${isQuickMode ? 'Chuyển kho nhanh' : 'Điều chuyển hàng'} từ ${sourceWh?.code || fromWhId} sang ${destWh?.code || toWhId}`,
      note: note.trim() || undefined,
    };

    try {
      createdTransfer = isQuickMode
        ? await WarehouseService.quickStockTransfer(payload)
        : await WarehouseService.createStockTransfer(payload);
      apiSynced = true;
    } catch (err) {
      const errStatus =
        getHttpErrorStatus(err) ??
        (typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : undefined);
      const errMessage = getApiErrorMessage(err);

      // If talking to real warehouses and server explicitly returned an error (4xx/5xx),
      // keep modal open and surface the exact error instead of faking a local transfer.
      if (!isDemoWarehousePair && errStatus && errStatus >= 400) {
        setSubmitError(`Lỗi API (${errStatus}): ${errMessage}`);
        dispatch(showErrorToast(`Chuyển kho thất bại: ${errMessage}`));
        setIsSubmitting(false);
        return;
      }

      dispatch(
        showErrorToast(
          `API ${isQuickMode ? 'chuyển kho nhanh' : 'điều chuyển kho'} chưa phản hồi (${errMessage}). Đã lưu tạm vào dữ liệu cục bộ.`,
        ),
      );
    }

    // Sync local Redux inventory state immediately on quick transfer or demo fallback
    if (isQuickMode || !apiSynced) {
      for (const r of resolvedRows) {
        if (!r.productId && !r.sku) continue;
        dispatch(
          transferStockBetweenWarehouses({
            productId: r.productId || r.sku,
            sku: r.sku || undefined,
            fromWarehouseId: fromWhId,
            fromWarehouseName: sourceWh?.name || fromWhId,
            toWarehouseId: toWhId,
            toWarehouseName: destWh?.name || toWhId,
            quantity: Number(r.quantity),
            sourceStockBefore: r.available,
            reason: payload.reason,
            staffName: user?.userName || 'Warehouse Manager',
          }),
        );
      }
    }

    if (apiSynced) {
      dispatch(
        showToast(
          isQuickMode
            ? `Chuyển kho nhanh hoàn tất${createdTransfer?.code ? ` (${createdTransfer.code})` : ''}: ${totalQty} đơn vị từ ${sourceWh?.code} sang ${destWh?.code}!`
            : `Đã tạo phiếu điều chuyển${createdTransfer?.code ? ` ${createdTransfer.code}` : ''} (${totalQty} đơn vị) từ ${sourceWh?.code} sang ${destWh?.code}!`,
        ),
      );
    }

    setIsSubmitting(false);
    onCreated?.({
      mode,
      fromWarehouseId: fromWhId,
      toWarehouseId: toWhId,
      items: resolvedRows.map((r) => ({
        productId: r.productId || undefined,
        skuId: r.skuId || undefined,
        sku: r.sku,
        quantity: Number(r.quantity),
      })),
      transfer: createdTransfer,
    });
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={
        isQuickMode
          ? 'Chuyển Kho Nhanh (Quick Transfer)'
          : 'Tạo Phiếu Điều Chuyển Kho (Stock Transfer)'
      }
      description={
        isQuickMode
          ? 'Chuyển tồn kho trực tiếp và hoàn tất ngay trong 1 bước (POST /v1/api/warehouse/transfers/quick).'
          : 'Luân chuyển một hoặc nhiều SKU giữa các kho hàng (POST /v1/api/warehouse/transfers) theo quy trình PENDING → IN_TRANSIT → COMPLETED.'
      }
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Transfer Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setMode('standard')}
            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
              !isQuickMode
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icons.Boxes size={14} />
            <span>Phiếu chuyển (3 bước)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('quick')}
            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
              isQuickMode
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icons.Zap size={14} />
            <span>Chuyển nhanh (Hoàn tất ngay)</span>
          </button>
        </div>

        {isQuickMode && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300">
            <Icons.Zap size={15} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <div className="text-[11px] leading-relaxed">
              <strong className="font-semibold">Chế độ chuyển kho nhanh:</strong> Hệ thống sẽ tạo
              phiếu trạng thái <span className="font-mono font-bold">COMPLETED</span>, tự động trừ
              tồn kho xuất và cộng tồn kho nhận ngay lập tức mà không cần bước xác nhận xuất/nhận.
            </div>
          </div>
        )}

        {submitError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <Icons.AlertCircle size={15} className="shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed">{submitError}</div>
          </div>
        )}

        {/* Source & Dest Warehouse */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kho xuất hàng (Source) *
            </label>
            <select
              value={fromWhId}
              onChange={(e) => handleSourceWarehouseChange(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
            >
              {activeWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.code}] {w.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwapWarehouses}
            disabled={!fromWhId || !toWhId || fromWhId === toWhId}
            title="Đổi chiều kho xuất / kho nhận"
            className="h-9 w-9 mx-auto flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Icons.ArrowUpDown size={14} className="sm:rotate-90" />
          </button>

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
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="font-bold text-slate-800 dark:text-slate-200">
                Danh sách sản phẩm điều chuyển ({rows.length})
              </label>
              {isSourceLoading ? (
                <span className="text-[10px] text-slate-400">Đang tải tồn kho xuất...</span>
              ) : isSourceApiLoaded ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium">
                  Tồn thực tế kho xuất ({sourceOptions.length} SKU)
                </span>
              ) : null}
            </div>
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

          {isSourceApiLoaded && sourceOptions.length === 0 && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <Icons.AlertTriangle size={14} className="shrink-0" />
              <span>Kho xuất hiện không còn SKU nào có tồn kho &gt; 0. Hãy chọn kho xuất khác hoặc nhập hàng trước.</span>
            </div>
          )}

          <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
            {rows.map((row, idx) => {
              const matchedOpt = findMatchingOption(row);
              const available = matchedOpt?.available;
              const isOver =
                isSourceApiLoaded &&
                typeof available === 'number' &&
                Number(row.quantity) > available;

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
                      value={matchedOpt?.key || ''}
                      onChange={(e) => handleOptionSelect(row.rowId, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500 text-slate-900 dark:text-white"
                    >
                      <option value="">-- Chọn sản phẩm trong kho xuất hoặc nhập SKU --</option>
                      {sourceOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          [{opt.sku}] {opt.productName} — Khả dụng: {opt.available}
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
                      <div className="flex items-center justify-between mb-0.5">
                        <span className={`text-[10px] ${isOver ? 'text-rose-500 font-semibold' : 'text-slate-400'}`}>
                          SL Chuyển * {typeof available === 'number' ? `(Tồn: ${available})` : ''}
                        </span>
                        {typeof available === 'number' && available > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId ? { ...r, quantity: available } : r,
                                ),
                              )
                            }
                            className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Chuyển hết
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={1}
                        max={isSourceApiLoaded && typeof available === 'number' ? available : undefined}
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
                        className={`w-full px-2.5 py-1.5 font-mono font-bold bg-white dark:bg-slate-900 border rounded-lg outline-none ${
                          isOver
                            ? 'border-rose-400 text-rose-600 dark:border-rose-700'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      {typeof available === 'number' && !isOver && (
                        <div className="mt-0.5 text-[10px]">
                          {available - Number(row.quantity) <= 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Chuyển hết (kho xuất còn 0)
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">
                              Kho xuất còn lại: {available - Number(row.quantity)}
                            </span>
                          )}
                        </div>
                      )}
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
              disabled={
                totalQty <= 0 ||
                !fromWhId ||
                !toWhId ||
                fromWhId === toWhId ||
                hasOverStockError
              }
              leftIcon={isQuickMode ? <Icons.Zap size={15} /> : <Icons.Boxes size={15} />}
            >
              {isQuickMode ? 'Chuyển Kho Nhanh Ngay' : 'Tạo Phiếu Chuyển Kho'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
