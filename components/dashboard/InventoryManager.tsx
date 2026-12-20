'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setActiveWarehouse } from '@/store/slices/scopeSlice';
import { syncWarehouseInventoryToProducts } from '@/store/slices/productsSlice';
import { Product, InventoryLog } from '@/types/product';
import {
  ReceiptType,
  TransferMode,
  WarehouseInventoryItem,
  WarehouseStockSummary,
} from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { useWarehousePermissions } from '@/lib/auth/permissions';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { InventoryStatsCards } from './inventory/InventoryStatsCards';
import { InventoryStockTable } from './inventory/InventoryStockTable';
import {
  DefaultTransferItem,
  StockTransferModal,
  TransferCompletedMeta,
} from './inventory/StockTransferModal';
import { StockOperationModal } from './warehouse/StockOperationModal';
import { WarehouseReceiptsPanel } from './warehouse/WarehouseReceiptsPanel';
import { StockTransfersPanel } from './warehouse/StockTransfersPanel';
import { WarehouseMovementsPanel } from './warehouse/WarehouseMovementsPanel';
import { WarehouseRolesPanel } from './warehouse/WarehouseRolesPanel';
import { WarehouseDetailModal } from './warehouse/WarehouseDetailModal';

type WarehouseSubTab = 'stock' | 'receipts' | 'transfers' | 'movements' | 'roles';

interface InventoryManagerProps {
  products: Product[];
  logs: InventoryLog[];
}

export const InventoryManager: React.FC<InventoryManagerProps> = ({
  products,
  logs,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const perms = useWarehousePermissions();

  const { shops, warehouses, activeShopId, activeWarehouseId } = useAppSelector(
    (s) => s.scope,
  );

  const activeShop = shops.find((s) => s.id === activeShopId);
  const activeWarehouse = warehouses.find((w) => w.id === activeWarehouseId);

  const tabParam = searchParams.get('tab');
  const activeSubTab: WarehouseSubTab =
    tabParam === 'receipts'
      ? 'receipts'
      : tabParam === 'transfers'
      ? 'transfers'
      : tabParam === 'movements' || tabParam === 'logs'
      ? 'movements'
      : tabParam === 'roles'
      ? 'roles'
      : 'stock';

  const statusParam = searchParams.get('status');
  const filterStockStatus: 'all' | 'low' | 'out' =
    statusParam === 'low' || statusParam === 'out' ? statusParam : 'all';

  const [searchTerm, setSearchTerm] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  // Live API inventory & summary for active warehouse (keyed by warehouseId to prevent stale bleed)
  const [warehouseApiState, setWarehouseApiState] = useState<{
    warehouseId: string;
    summary: WarehouseStockSummary | null;
    inventory: WarehouseInventoryItem[];
    inventoryLoaded: boolean;
  } | null>(null);
  const [isFetchingOverview, setIsFetchingOverview] = useState(false);
  const [stockSource, setStockSource] = useState<'catalog' | 'api'>('api');

  // Modals
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferModalMode, setTransferModalMode] = useState<TransferMode>('standard');
  const [transferTargetProduct, setTransferTargetProduct] = useState<Product | undefined>(
    undefined,
  );
  const [transferTargetItem, setTransferTargetItem] = useState<DefaultTransferItem | undefined>(
    undefined,
  );
  const [stockOpOpen, setStockOpOpen] = useState(false);
  const [stockOpType, setStockOpType] = useState<ReceiptType>('INBOUND');
  const [stockOpProduct, setStockOpProduct] = useState<Product | undefined>(undefined);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  const updateUrlParams = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => params.set(k, v));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    if (!searchParams.get('tab')) {
      updateUrlParams({ tab: 'stock' });
    }
  }, [searchParams, updateUrlParams]);

  // Fetch live warehouse summary & inventory when a specific warehouse is active;
  // when 'all' is active, refresh active warehouses in background so breakdown badges stay accurate.
  useEffect(() => {
    let cancelled = false;

    if (!activeWarehouseId || activeWarehouseId === 'all') {
      const activeWhs = warehouses.filter((w) => w.status === 'ACTIVE');
      if (activeWhs.length === 0) return;

      const syncAllWarehouses = async () => {
        const results = await Promise.allSettled(
          activeWhs.map(async (wh) => ({
            warehouseId: wh.id,
            items: await WarehouseService.getWarehouseInventory(wh.id, { limit: 100 }),
          })),
        );
        if (cancelled) return;
        for (const res of results) {
          if (res.status === 'fulfilled') {
            dispatch(
              syncWarehouseInventoryToProducts({
                warehouseId: res.value.warehouseId,
                items: res.value.items.map((item) => ({
                  productId: item.productId || undefined,
                  sku: item.sku,
                  quantity: item.quantity,
                })),
              }),
            );
          }
        }
      };

      void syncAllWarehouses();
      return () => {
        cancelled = true;
      };
    }

    const targetWarehouseId = activeWarehouseId;

    const loadOverview = async () => {
      setIsFetchingOverview(true);
      const [summaryRes, inventoryRes] = await Promise.allSettled([
        WarehouseService.getWarehouseStockSummary(targetWarehouseId),
        WarehouseService.getWarehouseInventory(targetWarehouseId, { limit: 100 }),
      ]);

      if (cancelled) return;

      const loadedInventory = inventoryRes.status === 'fulfilled' ? inventoryRes.value : [];
      setWarehouseApiState({
        warehouseId: targetWarehouseId,
        summary: summaryRes.status === 'fulfilled' ? summaryRes.value : null,
        inventory: loadedInventory,
        inventoryLoaded: inventoryRes.status === 'fulfilled',
      });
      if (inventoryRes.status === 'fulfilled') {
        dispatch(
          syncWarehouseInventoryToProducts({
            warehouseId: targetWarehouseId,
            items: loadedInventory.map((item) => ({
              productId: item.productId || undefined,
              sku: item.sku,
              quantity: item.quantity,
            })),
          }),
        );
      }
      setIsFetchingOverview(false);
    };

    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, [activeWarehouseId, refreshKey, dispatch, warehouses]);

  const isCurrentWhData =
    activeWarehouseId !== 'all' && warehouseApiState?.warehouseId === activeWarehouseId;
  const loadingApiStock =
    activeWarehouseId !== 'all' && (!isCurrentWhData || isFetchingOverview);
  const effectiveApiSummary = isCurrentWhData ? warehouseApiState.summary : null;
  const effectiveApiInventory = isCurrentWhData ? warehouseApiState.inventory : [];
  const isApiInventoryLoaded = isCurrentWhData && warehouseApiState.inventoryLoaded;

  const setActiveSubTab = (tab: WarehouseSubTab) => {
    updateUrlParams({ tab });
  };

  const setFilterStockStatus = (status: 'all' | 'low' | 'out') => {
    updateUrlParams({ status });
  };

  const getProductStockForScope = (p: Product, whId: string): number => {
    if (whId === 'all') return p.stock;
    if (whId === activeWarehouseId && isApiInventoryLoaded) {
      const matchedItems = effectiveApiInventory.filter(
        (item) =>
          item.productId === p.id ||
          (Boolean(p.product_id) && item.productId === p.product_id) ||
          (Boolean(p.spu_id) && item.productId === p.spu_id) ||
          item.sku === p.sku,
      );
      return matchedItems.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
    }
    if (p.warehouseStock && typeof p.warehouseStock[whId] === 'number') {
      return p.warehouseStock[whId];
    }
    if (whId === 'wh-a1') return Math.round(p.stock * 0.5);
    if (whId === 'wh-a2') return Math.round(p.stock * 0.3);
    if (whId === 'wh-b1') {
      return Math.max(
        0,
        p.stock - Math.round(p.stock * 0.5) - Math.round(p.stock * 0.3),
      );
    }
    return Math.max(0, Math.round(p.stock / 3));
  };

  const filteredProducts = products.filter((p) => {
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (!p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) {
        return false;
      }
    }
    const currentStock = getProductStockForScope(p, activeWarehouseId);
    const threshold =
      activeWarehouseId === 'all'
        ? p.lowStockThreshold
        : Math.max(1, Math.round(p.lowStockThreshold * 0.4));

    if (activeWarehouseId !== 'all' && filterStockStatus === 'all' && currentStock <= 0) {
      return false;
    }
    if (filterStockStatus === 'low' && (currentStock > threshold || currentStock === 0)) {
      return false;
    }
    if (filterStockStatus === 'out' && currentStock > 0) return false;
    return true;
  });

  const activeApiInventory = effectiveApiInventory.filter((item) => item.quantity > 0);

  const filteredApiInventory = effectiveApiInventory.filter((item) => {
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (
        !item.productName.toLowerCase().includes(q) &&
        !item.sku.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    if (filterStockStatus === 'all' && item.quantity <= 0) {
      return false;
    }
    if (
      filterStockStatus === 'low' &&
      (item.quantity > item.lowStockThreshold || item.quantity === 0)
    ) {
      return false;
    }
    if (filterStockStatus === 'out' && item.quantity > 0) return false;
    return true;
  });

  const localActiveProductCount =
    activeWarehouseId === 'all'
      ? products.length
      : products.filter((p) => getProductStockForScope(p, activeWarehouseId) > 0).length;

  const localLowStockCount = products.filter((p) => {
    const s = getProductStockForScope(p, activeWarehouseId);
    const threshold =
      activeWarehouseId === 'all'
        ? p.lowStockThreshold
        : Math.max(1, Math.round(p.lowStockThreshold * 0.4));
    return s <= threshold && s > 0;
  }).length;

  const localOutOfStockCount = products.filter(
    (p) => getProductStockForScope(p, activeWarehouseId) === 0,
  ).length;

  const localTotalUnits = products.reduce(
    (acc, p) => acc + getProductStockForScope(p, activeWarehouseId),
    0,
  );

  const displayTotalUnits = effectiveApiSummary
    ? effectiveApiSummary.totalQuantity
    : isApiInventoryLoaded
    ? activeApiInventory.reduce((sum, item) => sum + item.quantity, 0)
    : localTotalUnits;
  const displayProductCount = isApiInventoryLoaded
    ? activeApiInventory.length
    : effectiveApiSummary
    ? effectiveApiSummary.totalSkus
    : localActiveProductCount;
  const displayLowStock = isApiInventoryLoaded
    ? activeApiInventory.filter((item) => item.quantity <= item.lowStockThreshold).length
    : effectiveApiSummary
    ? effectiveApiSummary.lowStockCount
    : localLowStockCount;
  const displayOutOfStock = isApiInventoryLoaded
    ? effectiveApiInventory.filter((item) => item.quantity === 0).length
    : effectiveApiSummary
    ? effectiveApiSummary.outOfStockCount
    : localOutOfStockCount;

  const resolveProductFromInventoryItem = (item: WarehouseInventoryItem): Product => {
    const matched = products.find(
      (p) =>
        p.id === item.productId ||
        p.product_id === item.productId ||
        p.spu_id === item.productId ||
        p.sku === item.sku,
    );
    if (matched) return matched;
    return {
      id: item.productId,
      product_id: item.productId,
      spu_id: item.productId,
      sku: item.sku,
      name: item.productName,
      slug: item.sku.toLowerCase(),
      description: '',
      category: item.category || '',
      categoryId: '',
      brand: '',
      tags: [],
      price: item.unitCost || 0,
      costPrice: item.unitCost || 0,
      stock: item.quantity,
      lowStockThreshold: item.lowStockThreshold,
      warehouseLocation: item.location,
      warehouseStock: { [item.warehouseId]: item.quantity },
      thumbnail: item.thumbnail || '',
      images: [],
      status: item.quantity > 0 ? 'active' : 'out_of_stock',
      soldCount: 0,
      rating: 0,
      reviewCount: 0,
      revenue: 0,
      hasVariants: false,
      channels: [],
      createdAt: item.updatedAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString(),
    };
  };

  const handleOpenAdjust = (product: Product, type: 'in' | 'out' = 'in') => {
    setStockOpProduct(product);
    setStockOpType(type === 'out' ? 'OUTBOUND' : 'INBOUND');
    setStockOpOpen(true);
  };

  const handleOpenOperation = (type: ReceiptType) => {
    setStockOpProduct(undefined);
    setStockOpType(type);
    setStockOpOpen(true);
  };

  const handleOpenTransfer = (product?: Product, mode: TransferMode = 'standard') => {
    setTransferTargetProduct(product);
    setTransferTargetItem(undefined);
    setTransferModalMode(mode);
    setIsTransferModalOpen(true);
  };

  const handleOpenTransferItem = (
    item: WarehouseInventoryItem,
    mode: TransferMode = 'standard',
  ) => {
    setTransferTargetProduct(undefined);
    setTransferTargetItem({
      productId: item.productId,
      skuId: item.skuId,
      sku: item.sku,
      productName: item.productName,
      availableQuantity: item.availableQuantity ?? item.quantity,
    });
    setTransferModalMode(mode);
    setIsTransferModalOpen(true);
  };

  const handleDataChanged = () => {
    setRefreshKey((k) => k + 1);
  };

  const handleTransferCreated = (meta?: TransferCompletedMeta) => {
    // Optimistically deduct moved items from currently displayed source warehouse inventory
    if (
      meta &&
      meta.mode === 'quick' &&
      warehouseApiState &&
      warehouseApiState.warehouseId === meta.fromWarehouseId
    ) {
      setWarehouseApiState((prev) => {
        if (!prev || prev.warehouseId !== meta.fromWarehouseId) return prev;
        const nextInventory = prev.inventory.map((item) => {
          const movedQty = meta.items
            .filter(
              (m) =>
                (Boolean(m.skuId) && item.skuId === m.skuId) ||
                (Boolean(m.sku) && item.sku === m.sku) ||
                (Boolean(m.productId) && item.productId === m.productId),
            )
            .reduce((sum, m) => sum + Math.max(0, m.quantity), 0);
          if (movedQty <= 0) return item;
          const nextQty = Math.max(0, item.quantity - movedQty);
          const nextAvail = Math.max(0, (item.availableQuantity ?? item.quantity) - movedQty);
          return {
            ...item,
            quantity: nextQty,
            availableQuantity: Math.min(nextQty, nextAvail),
          };
        });
        return {
          ...prev,
          inventory: nextInventory,
        };
      });
    }
    handleDataChanged();
  };

  const filteredLogs = logs.filter((log) => {
    if (activeWarehouseId === 'all') return true;
    if (log.warehouseId) {
      return (
        log.warehouseId === activeWarehouseId ||
        log.targetWarehouseId === activeWarehouseId
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Scope Context Banner & Quick Warehouse Operations */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-gradient-to-r from-slate-50 via-indigo-50/30 to-emerald-50/30 dark:from-slate-900 dark:via-indigo-950/20 dark:to-emerald-950/20 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 shadow-xs">
            {activeWarehouseId === 'all' ? (
              <Icons.Boxes size={20} />
            ) : (
              <Icons.Store size={20} />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Phạm vi tồn kho:
              </span>
              {activeWarehouse ? (
                <button
                  type="button"
                  onClick={() => setDetailModalOpen(true)}
                  className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-100 transition-colors cursor-pointer"
                  title="Xem chi tiết & tổng quan kho"
                >
                  {activeWarehouse.name} [{activeWarehouse.code}]
                </button>
              ) : activeShop ? (
                <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100/70 dark:bg-indigo-950/60 px-2.5 py-0.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80">
                  {activeShop.name} (Tất cả kho)
                </span>
              ) : (
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-200/80 dark:bg-slate-800 px-2.5 py-0.5 rounded-lg">
                  Toàn hệ thống (Tất cả Cửa hàng & Kho)
                </span>
              )}

              {activeWarehouse?.managerName && (
                <span className="text-[11px] text-slate-500">
                  • Trưởng kho: <strong>{activeWarehouse.managerName}</strong>
                </span>
              )}
              {effectiveApiSummary && (
                <Badge variant="success" size="sm">
                  API Summary Live
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {activeWarehouseId !== 'all'
                ? `Số liệu, phiếu nhập/xuất và thẻ kho đang được lọc theo kho ${activeWarehouse?.code}.`
                : 'Đang tổng hợp tồn kho toàn mạng lưới. Chọn 1 kho cụ thể để xem tổng quan sức chứa & thẻ kho chi tiết.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
          {activeWarehouseId !== 'all' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Icons.Eye size={14} />}
                onClick={() => setDetailModalOpen(true)}
              >
                Chi tiết kho
              </Button>
              <button
                type="button"
                onClick={() => dispatch(setActiveWarehouse('all'))}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold px-2 py-1 cursor-pointer"
              >
                Tất cả kho
              </button>
            </>
          )}

          {perms.canCreateInbound && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Icons.Plus size={14} />}
              onClick={() => handleOpenOperation('INBOUND')}
            >
              Nhập kho
            </Button>
          )}

          {perms.canCreateOutbound && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icons.Minus size={14} />}
              onClick={() => handleOpenOperation('OUTBOUND')}
            >
              Xuất kho
            </Button>
          )}

          {perms.canCreateAdjustment && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icons.Sliders size={14} />}
              onClick={() => handleOpenOperation('ADJUSTMENT')}
            >
              Kiểm kê
            </Button>
          )}

          {perms.canCreateTransfer && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                leftIcon={<Icons.Zap size={14} />}
                onClick={() => handleOpenTransfer(undefined, 'quick')}
              >
                Chuyển Kho Nhanh
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Icons.Boxes size={15} />}
                onClick={() => handleOpenTransfer(undefined, 'standard')}
              >
                Điều Chuyển Kho
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <InventoryStatsCards
        totalUnits={displayTotalUnits}
        productCount={displayProductCount}
        lowStockCount={displayLowStock}
        outOfStockCount={displayOutOfStock}
      />

      {/* Extra Warehouse Summary Bar when API summary is available */}
      {effectiveApiSummary && activeWarehouse && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs text-xs">
          <div>
            <span className="text-[11px] text-slate-400">Khả dụng / Đang giữ chỗ</span>
            <div className="font-bold text-slate-900 dark:text-white font-mono mt-0.5">
              {effectiveApiSummary.availableQuantity.toLocaleString('vi-VN')} /{' '}
              <span className="text-amber-600">
                {effectiveApiSummary.reservedQuantity.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-400">Tổng giá trị tồn kho</span>
            <div className="font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
              {effectiveApiSummary.totalValue.toLocaleString('vi-VN')} ₫
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-400">Sức chứa tối đa</span>
            <div className="font-bold text-slate-800 dark:text-slate-200 font-mono mt-0.5">
              {(effectiveApiSummary.capacity || activeWarehouse.capacity || 0).toLocaleString('vi-VN')} đv
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-400">Tỷ lệ lấp đầy</span>
            <div className="flex items-center gap-2 mt-1">
              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    effectiveApiSummary.utilizationPercent >= 90
                      ? 'bg-rose-500'
                      : effectiveApiSummary.utilizationPercent >= 70
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, effectiveApiSummary.utilizationPercent)}%` }}
                />
              </div>
              <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                {effectiveApiSummary.utilizationPercent}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Operations Card with 5 URL-Synced Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm space-y-4">
        <div className="sticky top-16 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 py-3 -mt-2">
          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setActiveSubTab('stock')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSubTab === 'stock'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t('inventory.tab_stock_list')} ({displayProductCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('receipts')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSubTab === 'receipts'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Phiếu Nhập/Xuất
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('transfers')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSubTab === 'transfers'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Điều Chuyển Kho
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('movements')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSubTab === 'movements'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Thẻ Kho / Lịch Sử ({filteredLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('roles')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSubTab === 'roles'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Phân Quyền Kho
            </button>
          </div>

          {activeSubTab === 'stock' && (
            <div className="flex flex-wrap items-center gap-2">
              {activeWarehouseId !== 'all' && (
                <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setStockSource('api')}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      stockSource === 'api'
                        ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Tồn kho API ({activeApiInventory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockSource('catalog')}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      stockSource === 'catalog'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Danh mục ({localActiveProductCount})
                  </button>
                </div>
              )}

              <div className="relative">
                <Icons.Search
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm tên SP, SKU..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 w-44"
                />
              </div>

              <select
                value={filterStockStatus}
                onChange={(e) =>
                  setFilterStockStatus(e.target.value as 'all' | 'low' | 'out')
                }
                className="text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-slate-800 dark:text-slate-200 outline-none"
              >
                <option value="all">{t('inventory.filter_all_status')}</option>
                <option value="low">
                  {t('products.stock_low')} ({displayLowStock})
                </option>
                <option value="out">
                  {t('products.tab_out_of_stock')} ({displayOutOfStock})
                </option>
              </select>
            </div>
          )}
        </div>

        {/* Tab 1: Stock List (Live API Inventory + Catalog) */}
        {activeSubTab === 'stock' &&
          (stockSource === 'api' &&
          activeWarehouseId !== 'all' &&
          (loadingApiStock || isApiInventoryLoaded) ? (
            <div className="overflow-x-auto custom-scrollbar rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full min-w-[820px] text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Sản phẩm / SKU</th>
                    <th className="py-3 px-4 font-semibold">Vị trí kệ</th>
                    <th className="py-3 px-4 font-semibold text-right">Tổng tồn</th>
                    <th className="py-3 px-4 font-semibold text-right">Khả dụng</th>
                    <th className="py-3 px-4 font-semibold text-right">Giữ chỗ</th>
                    <th className="py-3 px-4 font-semibold text-right">Ngưỡng cảnh báo</th>
                    <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loadingApiStock ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Đang tải tồn kho từ API GET /:warehouseId/inventory...
                      </td>
                    </tr>
                  ) : filteredApiInventory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        {filterStockStatus === 'out'
                          ? 'Không có sản phẩm hết tồn (0) tại kho này.'
                          : 'Kho này hiện chưa có sản phẩm tồn kho.'}
                      </td>
                    </tr>
                  ) : (
                    filteredApiInventory.map((item) => {
                      const isOut = item.quantity === 0;
                      const isLow = item.quantity > 0 && item.quantity <= item.lowStockThreshold;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.productName}
                            </div>
                            <div className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                              {item.sku}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">
                            {item.location || '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Badge
                              variant={isOut ? 'danger' : isLow ? 'warning' : 'success'}
                            >
                              {item.quantity}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold">
                            {item.availableQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-amber-600">
                            {item.reservedQuantity}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-500">
                            ≥ {item.lowStockThreshold}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {perms.canCreateTransfer && !isOut && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-xs h-7 px-2 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                                    onClick={() => handleOpenTransferItem(item, 'standard')}
                                    title="Tạo phiếu chuyển kho sản phẩm này"
                                    leftIcon={<Icons.Boxes size={12} />}
                                  >
                                    Chuyển
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-xs h-7 px-2 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                    onClick={() => handleOpenTransferItem(item, 'quick')}
                                    title="Chuyển kho nhanh (hoàn tất ngay)"
                                    leftIcon={<Icons.Zap size={12} />}
                                  >
                                    Nhanh
                                  </Button>
                                </>
                              )}
                              {perms.canCreateInbound && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="text-xs h-7 px-2"
                                  onClick={() =>
                                    handleOpenAdjust(resolveProductFromInventoryItem(item), 'in')
                                  }
                                  leftIcon={<Icons.Plus size={12} />}
                                >
                                  Nhập
                                </Button>
                              )}
                              {perms.canCreateOutbound && !isOut && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs h-7 px-2 text-slate-500"
                                  onClick={() =>
                                    handleOpenAdjust(resolveProductFromInventoryItem(item), 'out')
                                  }
                                  leftIcon={<Icons.Minus size={12} />}
                                >
                                  Xuất
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <InventoryStockTable
              products={filteredProducts}
              activeWarehouseId={activeWarehouseId}
              warehouses={warehouses}
              getScopedStock={getProductStockForScope}
              onOpenAdjust={handleOpenAdjust}
              onOpenTransfer={(product) => handleOpenTransfer(product, 'standard')}
              onOpenQuickTransfer={
                perms.canCreateTransfer
                  ? (product) => handleOpenTransfer(product, 'quick')
                  : undefined
              }
            />
          ))}

        {/* Tab 2: Warehouse Receipts */}
        {activeSubTab === 'receipts' && (
          <WarehouseReceiptsPanel
            activeWarehouseId={activeWarehouseId}
            warehouses={warehouses}
            refreshKey={refreshKey}
            onOpenStockOperation={handleOpenOperation}
          />
        )}

        {/* Tab 3: Stock Transfers */}
        {activeSubTab === 'transfers' && (
          <StockTransfersPanel
            shops={shops}
            warehouses={warehouses}
            activeShopId={activeShopId}
            refreshKey={refreshKey}
            onOpenCreateTransfer={() => handleOpenTransfer(undefined, 'standard')}
            onOpenQuickTransfer={() => handleOpenTransfer(undefined, 'quick')}
            onTransferChanged={handleDataChanged}
          />
        )}

        {/* Tab 4: Stock Movements (Thẻ kho) */}
        {activeSubTab === 'movements' && (
          <WarehouseMovementsPanel
            activeWarehouseId={activeWarehouseId}
            warehouses={warehouses}
            fallbackLogs={filteredLogs}
            refreshKey={refreshKey}
          />
        )}

        {/* Tab 5: Warehouse Role Assignments */}
        {activeSubTab === 'roles' && (
          <WarehouseRolesPanel
            shops={shops}
            warehouses={warehouses}
            activeShopId={activeShopId}
            activeWarehouseId={activeWarehouseId}
          />
        )}
      </div>

      {/* Stock Operation Modal (Inbound / Outbound / Adjustment) */}
      <StockOperationModal
        isOpen={stockOpOpen}
        onClose={() => {
          setStockOpOpen(false);
          setStockOpProduct(undefined);
        }}
        defaultType={stockOpType}
        defaultWarehouseId={activeWarehouseId}
        defaultProduct={stockOpProduct}
        products={products}
        onSuccess={handleDataChanged}
      />

      {/* Stock Transfer Modal */}
      <StockTransferModal
        isOpen={isTransferModalOpen}
        onClose={() => {
          setIsTransferModalOpen(false);
          setTransferTargetProduct(undefined);
          setTransferTargetItem(undefined);
        }}
        products={products}
        defaultProductId={transferTargetProduct?.id}
        defaultTransferItem={transferTargetItem}
        defaultSourceWarehouseId={
          activeWarehouseId !== 'all' ? activeWarehouseId : undefined
        }
        defaultMode={transferModalMode}
        onCreated={handleTransferCreated}
      />

      {/* Active Warehouse Detail Modal */}
      <WarehouseDetailModal
        isOpen={detailModalOpen}
        warehouse={activeWarehouse || null}
        shopName={activeShop?.name}
        onClose={() => setDetailModalOpen(false)}
      />
    </div>
  );
};
