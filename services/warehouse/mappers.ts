import {
  extractArrayByKeys,
  extractIdString,
  extractMetadataObject,
  isRecord,
  safeExtractString,
} from '@/lib/utils/extract';
import { IWarehouse } from '@/types/scope';
import {
  ReceiptType,
  StockMovement,
  StockTransfer,
  StockTransferItem,
  TransferStatus,
  WarehouseDetail,
  WarehouseInventoryItem,
  WarehouseReceipt,
  WarehouseReceiptItem,
  WarehouseRole,
  WarehouseRoleAssignment,
  WarehouseStatus,
  WarehouseStockSummary,
} from '@/types/warehouse';

function toNumber(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function toIsoString(val: unknown): string {
  if (typeof val === 'string' && val.trim()) return val;
  if (val instanceof Date) return val.toISOString();
  return new Date().toISOString();
}

function normalizeWarehouseStatus(val: unknown): WarehouseStatus {
  if (typeof val === 'boolean') return val ? 'ACTIVE' : 'INACTIVE';
  const upper = String(val ?? 'ACTIVE').trim().toUpperCase();
  if (upper === 'INACTIVE' || upper === 'DISABLED' || upper === 'DELETED' || upper === 'CLOSED') {
    return 'INACTIVE';
  }
  return 'ACTIVE';
}

function normalizeWarehouseRole(val: unknown): WarehouseRole {
  const upper = String(val ?? 'WAREHOUSE_STAFF').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (
    upper === 'SUPER_ADMIN' ||
    upper === 'SHOP_OWNER' ||
    upper === 'WAREHOUSE_MANAGER' ||
    upper === 'WAREHOUSE_STAFF'
  ) {
    return upper;
  }
  return 'WAREHOUSE_STAFF';
}

function normalizeTransferStatus(val: unknown): TransferStatus {
  const upper = String(val ?? 'PENDING').trim().toUpperCase();
  if (
    upper === 'PENDING' ||
    upper === 'IN_TRANSIT' ||
    upper === 'COMPLETED' ||
    upper === 'CANCELLED'
  ) {
    return upper;
  }
  if (upper === 'DISPATCHED' || upper === 'SHIPPING') return 'IN_TRANSIT';
  if (upper === 'RECEIVED' || upper === 'DONE') return 'COMPLETED';
  if (upper === 'CANCELED') return 'CANCELLED';
  return 'PENDING';
}

function normalizeReceiptType(val: unknown): ReceiptType {
  const upper = String(val ?? 'INBOUND').trim().toUpperCase();
  if (upper === 'OUTBOUND' || upper === 'OUT' || upper === 'EXPORT') return 'OUTBOUND';
  if (upper === 'ADJUSTMENT' || upper === 'AUDIT' || upper === 'ADJUST') return 'ADJUSTMENT';
  return 'INBOUND';
}

export function mapWarehouseRecord(raw: Record<string, unknown>): WarehouseDetail {
  const id =
    extractIdString(raw._id ?? raw.id ?? raw.warehouse_id ?? raw.warehouseId) ||
    `wh-${Date.now()}`;
  const shopId =
    extractIdString(raw.shopId ?? raw.shop_id ?? raw.shop) || '';
  const name = safeExtractString(
    raw.name ?? raw.warehouse_name ?? raw.warehouseName,
    'Kho hàng',
  );
  const code = safeExtractString(
    raw.code ?? raw.warehouse_code ?? raw.warehouseCode,
    id.slice(-6).toUpperCase(),
  );
  const address = safeExtractString(
    raw.address ?? raw.warehouse_address ?? raw.location,
    '',
  );
  const managerObj = isRecord(raw.manager) ? raw.manager : null;
  const managerName = safeExtractString(
    raw.managerName ??
      raw.manager_name ??
      managerObj?.name ??
      managerObj?.userName ??
      raw.contactName,
    '',
  );
  const managerId = extractIdString(
    raw.managerId ?? raw.manager_id ?? managerObj?._id ?? managerObj?.id,
  ) || undefined;
  const phone = safeExtractString(
    raw.phone ?? raw.warehouse_phone ?? raw.contactPhone ?? managerObj?.phone,
    '',
  );
  const capacity = toNumber(raw.capacity ?? raw.max_capacity ?? raw.maxCapacity, 10000);
  const currentStockCount = toNumber(
    raw.currentStockCount ?? raw.current_stock ?? raw.totalStock ?? raw.totalQuantity,
    0,
  );
  const status = normalizeWarehouseStatus(raw.status ?? raw.isActive ?? raw.is_active);

  return {
    id,
    shopId,
    name,
    code,
    address,
    managerName: managerName || undefined,
    managerId,
    phone: phone || undefined,
    capacity,
    currentStockCount,
    status,
    description: safeExtractString(raw.description ?? raw.note, '') || undefined,
    createdAt: toIsoString(raw.createdAt ?? raw.created_at),
    updatedAt: raw.updatedAt || raw.updated_at ? toIsoString(raw.updatedAt ?? raw.updated_at) : undefined,
  };
}

export function toScopeWarehouse(detail: WarehouseDetail): IWarehouse {
  return {
    id: detail.id,
    shopId: detail.shopId,
    name: detail.name,
    code: detail.code,
    address: detail.address,
    managerName: detail.managerName,
    phone: detail.phone,
    status: detail.status,
    capacity: detail.capacity,
    currentStockCount: detail.currentStockCount,
    createdAt: detail.createdAt.split('T')[0] || detail.createdAt,
  };
}

export function mapWarehouseListResponse(data: unknown): WarehouseDetail[] {
  const rows = extractArrayByKeys(data, [
    'warehouses',
    'items',
    'docs',
    'list',
    'records',
  ]);
  if (!rows) return [];
  return rows.map(mapWarehouseRecord);
}

export function mapWarehouseDetailResponse(data: unknown): WarehouseDetail | null {
  const meta = extractMetadataObject(data);
  if (!meta) return null;
  const doc = isRecord(meta.warehouse) ? meta.warehouse : meta;
  return mapWarehouseRecord(doc);
}

export function mapWarehouseSummaryResponse(
  data: unknown,
  warehouseId: string,
): WarehouseStockSummary {
  const meta = extractMetadataObject(data) || {};
  const src = isRecord(meta.summary) ? meta.summary : meta;
  const totalQuantity = toNumber(
    src.totalQuantity ?? src.total_quantity ?? src.totalUnits ?? src.totalStock,
    0,
  );
  const reservedQuantity = toNumber(
    src.reservedQuantity ?? src.reserved_quantity ?? src.reserved,
    0,
  );
  const availableQuantity = toNumber(
    src.availableQuantity ?? src.available_quantity ?? src.available,
    Math.max(0, totalQuantity - reservedQuantity),
  );
  const capacity = toNumber(src.capacity ?? src.maxCapacity ?? src.max_capacity, 0);
  const utilizationPercent =
    src.utilizationPercent !== undefined
      ? toNumber(src.utilizationPercent, 0)
      : capacity > 0
      ? Math.min(100, Math.round((totalQuantity / capacity) * 100))
      : 0;

  return {
    warehouseId: extractIdString(src.warehouseId ?? src.warehouse_id) || warehouseId,
    totalSkus: toNumber(src.totalSkus ?? src.total_skus ?? src.skuCount, 0),
    totalProducts: toNumber(
      src.totalProducts ?? src.total_products ?? src.productCount ?? src.totalSkus,
      0,
    ),
    totalQuantity,
    availableQuantity,
    reservedQuantity,
    lowStockCount: toNumber(src.lowStockCount ?? src.low_stock_count ?? src.lowStock, 0),
    outOfStockCount: toNumber(
      src.outOfStockCount ?? src.out_of_stock_count ?? src.outOfStock,
      0,
    ),
    totalValue: toNumber(src.totalValue ?? src.total_value ?? src.inventoryValue, 0),
    capacity,
    utilizationPercent,
  };
}

export function mapWarehouseInventoryResponse(
  data: unknown,
  fallbackWarehouseId: string,
): WarehouseInventoryItem[] {
  const rows = extractArrayByKeys(data, [
    'inventory',
    'inventories',
    'items',
    'docs',
    'stocks',
    'list',
  ]);
  if (!rows) return [];

  return rows.map((raw, idx) => {
    const productObj = isRecord(raw.product) ? raw.product : null;
    const skuObj = isRecord(raw.sku) ? raw.sku : null;
    const quantity = toNumber(
      raw.quantity ??
        raw.qty ??
        raw.stock ??
        raw.inven_stock ??
        raw.currentStock ??
        raw.onHand ??
        raw.totalQuantity ??
        raw.total_quantity,
      0,
    );
    const reservedQuantity = toNumber(
      raw.reservedQuantity ?? raw.reserved_quantity ?? raw.reserved,
      0,
    );
    const availableQuantity = toNumber(
      raw.availableQuantity ?? raw.available_quantity ?? raw.available,
      Math.max(0, quantity - reservedQuantity),
    );

    const extractedProductId = extractIdString(
      raw.productId ?? raw.product_id ?? productObj?._id ?? productObj?.id,
    );
    const productId = extractedProductId || '';
    const skuId =
      extractIdString(raw.skuId ?? raw.sku_id ?? skuObj?._id ?? skuObj?.id) ||
      undefined;
    const sku = safeExtractString(
      raw.skuCode ??
        raw.sku_code ??
        (typeof raw.sku === 'string' ? raw.sku : skuObj?.sku_code ?? skuObj?.code) ??
        productObj?.sku,
      (extractedProductId || `SKU-${idx + 1}`).slice(-8).toUpperCase(),
    );

    return {
      id:
        extractIdString(raw._id ?? raw.id) ||
        `${fallbackWarehouseId}-${extractedProductId || sku}-${idx}`,
      warehouseId:
        extractIdString(raw.warehouseId ?? raw.warehouse_id) || fallbackWarehouseId,
      productId,
      skuId,
      sku,
      productName: safeExtractString(
        raw.productName ??
          raw.product_name ??
          productObj?.product_name ??
          productObj?.name,
        'Sản phẩm kho',
      ),
      thumbnail: safeExtractString(
        raw.thumbnail ?? productObj?.product_thumb ?? productObj?.thumbnail,
        '',
      ) || undefined,
      category: safeExtractString(raw.category ?? productObj?.category, '') || undefined,
      quantity,
      availableQuantity,
      reservedQuantity,
      lowStockThreshold: toNumber(
        raw.lowStockThreshold ?? raw.low_stock_threshold ?? raw.minThreshold,
        10,
      ),
      unitCost:
        raw.unitCost !== undefined || raw.unit_cost !== undefined
          ? toNumber(raw.unitCost ?? raw.unit_cost, 0)
          : undefined,
      location: safeExtractString(
        raw.location ?? raw.binLocation ?? raw.shelf ?? raw.inven_location,
        '',
      ) || undefined,
      updatedAt: raw.updatedAt || raw.updated_at ? toIsoString(raw.updatedAt ?? raw.updated_at) : undefined,
    };
  });
}

export function mapStockMovementsResponse(
  data: unknown,
  fallbackWarehouseId: string,
): StockMovement[] {
  const rows = extractArrayByKeys(data, [
    'movements',
    'items',
    'docs',
    'logs',
    'history',
    'list',
  ]);
  if (!rows) return [];

  return rows.map((raw, idx) => {
    const productObj = isRecord(raw.product) ? raw.product : null;
    const whObj = isRecord(raw.warehouse) ? raw.warehouse : null;
    const actorObj = isRecord(raw.performedBy)
      ? raw.performedBy
      : isRecord(raw.createdBy)
      ? raw.createdBy
      : null;

    const beforeQuantity = toNumber(
      raw.beforeQuantity ?? raw.before_quantity ?? raw.previousStock ?? raw.stockBefore,
      0,
    );
    const afterQuantity = toNumber(
      raw.afterQuantity ?? raw.after_quantity ?? raw.newStock ?? raw.stockAfter,
      0,
    );
    const quantityChange =
      raw.quantityChange !== undefined ||
      raw.quantity_change !== undefined ||
      raw.delta !== undefined ||
      raw.quantity !== undefined
        ? toNumber(
            raw.quantityChange ?? raw.quantity_change ?? raw.delta ?? raw.quantity,
            afterQuantity - beforeQuantity,
          )
        : afterQuantity - beforeQuantity;

    return {
      id: extractIdString(raw._id ?? raw.id) || `mov-${idx}-${Date.now()}`,
      warehouseId:
        extractIdString(raw.warehouseId ?? raw.warehouse_id ?? whObj?._id) ||
        fallbackWarehouseId,
      warehouseName: safeExtractString(
        raw.warehouseName ?? raw.warehouse_name ?? whObj?.name,
        '',
      ) || undefined,
      productId: extractIdString(raw.productId ?? raw.product_id ?? productObj?._id) || undefined,
      skuId: extractIdString(raw.skuId ?? raw.sku_id) || undefined,
      sku: safeExtractString(
        raw.sku ?? raw.skuCode ?? raw.sku_code ?? productObj?.sku,
        'N/A',
      ),
      productName: safeExtractString(
        raw.productName ?? raw.product_name ?? productObj?.name ?? productObj?.product_name,
        'Sản phẩm',
      ),
      type: String(raw.type ?? raw.movementType ?? raw.movement_type ?? 'ADJUSTMENT').toUpperCase(),
      quantityChange,
      beforeQuantity,
      afterQuantity,
      referenceType: safeExtractString(raw.referenceType ?? raw.reference_type, '') || undefined,
      referenceId: extractIdString(raw.referenceId ?? raw.reference_id) || undefined,
      referenceCode: safeExtractString(
        raw.referenceCode ?? raw.reference_code ?? raw.receiptCode ?? raw.transferCode,
        '',
      ) || undefined,
      reason: safeExtractString(raw.reason, '') || undefined,
      note: safeExtractString(raw.note ?? raw.notes, '') || undefined,
      performedBy: safeExtractString(
        raw.performedByName ??
          raw.staffName ??
          actorObj?.name ??
          actorObj?.userName ??
          actorObj?.email ??
          (typeof raw.performedBy === 'string' ? raw.performedBy : '') ??
          (typeof raw.createdBy === 'string' ? raw.createdBy : ''),
        'Hệ thống',
      ),
      createdAt: toIsoString(raw.createdAt ?? raw.created_at ?? raw.date),
    };
  });
}

function mapReceiptItem(raw: Record<string, unknown>, idx: number): WarehouseReceiptItem {
  const productObj = isRecord(raw.product) ? raw.product : null;
  const quantity = toNumber(raw.quantity ?? raw.qty ?? raw.quantityChange ?? raw.variance, 0);
  const systemQuantity =
    raw.systemQuantity !== undefined || raw.system_quantity !== undefined
      ? toNumber(raw.systemQuantity ?? raw.system_quantity, 0)
      : undefined;
  const actualQuantity =
    raw.actualQuantity !== undefined || raw.actual_quantity !== undefined
      ? toNumber(raw.actualQuantity ?? raw.actual_quantity, 0)
      : undefined;

  return {
    productId: extractIdString(raw.productId ?? raw.product_id ?? productObj?._id) || undefined,
    skuId: extractIdString(raw.skuId ?? raw.sku_id) || undefined,
    sku: safeExtractString(
      raw.sku ?? raw.skuCode ?? raw.sku_code ?? productObj?.sku,
      `SKU-${idx + 1}`,
    ),
    productName: safeExtractString(
      raw.productName ?? raw.product_name ?? productObj?.name ?? productObj?.product_name,
      '',
    ) || undefined,
    quantity,
    systemQuantity,
    actualQuantity,
    variance:
      raw.variance !== undefined
        ? toNumber(raw.variance, 0)
        : systemQuantity !== undefined && actualQuantity !== undefined
        ? actualQuantity - systemQuantity
        : undefined,
    unitCost:
      raw.unitCost !== undefined || raw.unit_cost !== undefined
        ? toNumber(raw.unitCost ?? raw.unit_cost, 0)
        : undefined,
    note: safeExtractString(raw.note, '') || undefined,
  };
}

export function mapReceiptRecord(raw: Record<string, unknown>): WarehouseReceipt {
  const id = extractIdString(raw._id ?? raw.id ?? raw.receiptId) || `rcp-${Date.now()}`;
  const whObj = isRecord(raw.warehouse) ? raw.warehouse : null;
  const creatorObj = isRecord(raw.createdBy) ? raw.createdBy : null;
  const rawItems = Array.isArray(raw.items) ? raw.items.filter(isRecord) : [];
  const items = rawItems.map(mapReceiptItem);

  const computedTotalQty = items.reduce((sum, item) => sum + Math.abs(item.quantity), 0);
  const computedTotalVal = items.reduce(
    (sum, item) => sum + Math.abs(item.quantity) * (item.unitCost || 0),
    0,
  );

  return {
    id,
    code: safeExtractString(
      raw.code ?? raw.receiptCode ?? raw.receipt_code,
      `RCP-${id.slice(-6).toUpperCase()}`,
    ),
    warehouseId: extractIdString(raw.warehouseId ?? raw.warehouse_id ?? whObj?._id) || '',
    warehouseName: safeExtractString(
      raw.warehouseName ?? raw.warehouse_name ?? whObj?.name,
      '',
    ) || undefined,
    shopId: extractIdString(raw.shopId ?? raw.shop_id) || undefined,
    type: normalizeReceiptType(raw.type ?? raw.receiptType ?? raw.receipt_type),
    status: safeExtractString(raw.status, 'COMPLETED').toUpperCase(),
    items,
    totalItems: toNumber(raw.totalItems ?? raw.total_items, items.length),
    totalQuantity: toNumber(raw.totalQuantity ?? raw.total_quantity, computedTotalQty),
    totalValue:
      raw.totalValue !== undefined || raw.total_value !== undefined
        ? toNumber(raw.totalValue ?? raw.total_value, computedTotalVal)
        : computedTotalVal || undefined,
    supplierName: safeExtractString(raw.supplierName ?? raw.supplier_name ?? raw.supplier, '') || undefined,
    destination: safeExtractString(raw.destination ?? raw.recipient, '') || undefined,
    referenceCode: safeExtractString(raw.referenceCode ?? raw.reference_code, '') || undefined,
    reason: safeExtractString(raw.reason, '') || undefined,
    note: safeExtractString(raw.note ?? raw.notes, '') || undefined,
    createdBy: safeExtractString(
      raw.createdByName ??
        creatorObj?.name ??
        creatorObj?.userName ??
        creatorObj?.email ??
        (typeof raw.createdBy === 'string' ? raw.createdBy : ''),
      '',
    ) || undefined,
    createdAt: toIsoString(raw.createdAt ?? raw.created_at),
    updatedAt: raw.updatedAt || raw.updated_at ? toIsoString(raw.updatedAt ?? raw.updated_at) : undefined,
  };
}

export function mapReceiptsListResponse(data: unknown): WarehouseReceipt[] {
  const rows = extractArrayByKeys(data, ['receipts', 'items', 'docs', 'list']);
  if (!rows) return [];
  return rows.map(mapReceiptRecord);
}

export function mapReceiptDetailResponse(data: unknown): WarehouseReceipt | null {
  const meta = extractMetadataObject(data);
  if (!meta) return null;
  const doc = isRecord(meta.receipt) ? meta.receipt : meta;
  return mapReceiptRecord(doc);
}

function mapTransferItem(raw: Record<string, unknown>, idx: number): StockTransferItem {
  const productObj = isRecord(raw.product) ? raw.product : null;
  return {
    productId: extractIdString(raw.productId ?? raw.product_id ?? productObj?._id) || undefined,
    skuId: extractIdString(raw.skuId ?? raw.sku_id) || undefined,
    sku: safeExtractString(
      raw.sku ?? raw.skuCode ?? raw.sku_code ?? productObj?.sku,
      `SKU-${idx + 1}`,
    ),
    productName: safeExtractString(
      raw.productName ?? raw.product_name ?? productObj?.name ?? productObj?.product_name,
      '',
    ) || undefined,
    quantity: toNumber(raw.quantity ?? raw.qty, 0),
    receivedQuantity:
      raw.receivedQuantity !== undefined || raw.received_quantity !== undefined
        ? toNumber(raw.receivedQuantity ?? raw.received_quantity, 0)
        : undefined,
    note: safeExtractString(raw.note, '') || undefined,
  };
}

export function mapTransferRecord(raw: Record<string, unknown>): StockTransfer {
  const id = extractIdString(raw._id ?? raw.id ?? raw.transferId) || `trf-${Date.now()}`;
  const fromWhObj = isRecord(raw.fromWarehouse)
    ? raw.fromWarehouse
    : isRecord(raw.sourceWarehouse)
    ? raw.sourceWarehouse
    : null;
  const toWhObj = isRecord(raw.toWarehouse)
    ? raw.toWarehouse
    : isRecord(raw.destinationWarehouse)
    ? raw.destinationWarehouse
    : null;
  const rawItems = Array.isArray(raw.items) ? raw.items.filter(isRecord) : [];
  const items = rawItems.map(mapTransferItem);

  const totalQuantity = toNumber(
    raw.totalQuantity ?? raw.total_quantity,
    items.reduce((sum, item) => sum + item.quantity, 0),
  );

  return {
    id,
    code: safeExtractString(
      raw.code ?? raw.transferCode ?? raw.transfer_code,
      `TRF-${id.slice(-6).toUpperCase()}`,
    ),
    shopId: extractIdString(raw.shopId ?? raw.shop_id) || '',
    fromWarehouseId:
      extractIdString(
        raw.fromWarehouseId ??
          raw.from_warehouse_id ??
          raw.sourceWarehouseId ??
          fromWhObj?._id,
      ) || '',
    fromWarehouseName: safeExtractString(
      raw.fromWarehouseName ?? raw.sourceWarehouseName ?? fromWhObj?.name,
      '',
    ) || undefined,
    fromWarehouseCode: safeExtractString(
      raw.fromWarehouseCode ?? raw.sourceWarehouseCode ?? fromWhObj?.code,
      '',
    ) || undefined,
    toWarehouseId:
      extractIdString(
        raw.toWarehouseId ??
          raw.to_warehouse_id ??
          raw.destinationWarehouseId ??
          toWhObj?._id,
      ) || '',
    toWarehouseName: safeExtractString(
      raw.toWarehouseName ?? raw.destinationWarehouseName ?? toWhObj?.name,
      '',
    ) || undefined,
    toWarehouseCode: safeExtractString(
      raw.toWarehouseCode ?? raw.destinationWarehouseCode ?? toWhObj?.code,
      '',
    ) || undefined,
    status: normalizeTransferStatus(raw.status),
    items,
    totalQuantity,
    reason: safeExtractString(raw.reason, '') || undefined,
    note: safeExtractString(raw.note ?? raw.notes, '') || undefined,
    cancelReason: safeExtractString(raw.cancelReason ?? raw.cancel_reason, '') || undefined,
    createdBy: safeExtractString(raw.createdByName ?? raw.createdBy, '') || undefined,
    dispatchedBy: safeExtractString(raw.dispatchedByName ?? raw.dispatchedBy, '') || undefined,
    receivedBy: safeExtractString(raw.receivedByName ?? raw.receivedBy, '') || undefined,
    createdAt: toIsoString(raw.createdAt ?? raw.created_at),
    dispatchedAt: raw.dispatchedAt || raw.dispatched_at ? toIsoString(raw.dispatchedAt ?? raw.dispatched_at) : undefined,
    receivedAt: raw.receivedAt || raw.received_at ? toIsoString(raw.receivedAt ?? raw.received_at) : undefined,
    cancelledAt: raw.cancelledAt || raw.cancelled_at ? toIsoString(raw.cancelledAt ?? raw.cancelled_at) : undefined,
  };
}

export function mapTransfersListResponse(data: unknown): StockTransfer[] {
  const rows = extractArrayByKeys(data, ['transfers', 'items', 'docs', 'list']);
  if (!rows) return [];
  return rows.map(mapTransferRecord);
}

export function mapTransferDetailResponse(data: unknown): StockTransfer | null {
  const meta = extractMetadataObject(data);
  if (!meta) return null;
  const doc = isRecord(meta.transfer)
    ? meta.transfer
    : isRecord(meta.stockTransfer)
    ? meta.stockTransfer
    : meta;
  return mapTransferRecord(doc);
}

export function mapRoleAssignmentRecord(
  raw: Record<string, unknown>,
  idx = 0,
): WarehouseRoleAssignment {
  const userObj = isRecord(raw.user) ? raw.user : null;
  const shopObj = isRecord(raw.shop) ? raw.shop : null;
  const whObj = isRecord(raw.warehouse) ? raw.warehouse : null;

  return {
    id: extractIdString(raw._id ?? raw.id ?? raw.assignmentId) || `assign-${idx}-${Date.now()}`,
    userId: extractIdString(raw.userId ?? raw.user_id ?? userObj?._id ?? userObj?.id) || '',
    userName: safeExtractString(
      raw.userName ?? raw.user_name ?? userObj?.name ?? userObj?.userName,
      '',
    ) || undefined,
    userEmail: safeExtractString(raw.userEmail ?? raw.email ?? userObj?.email, '') || undefined,
    role: normalizeWarehouseRole(raw.role ?? raw.assignedRole),
    shopId: extractIdString(raw.shopId ?? raw.shop_id ?? shopObj?._id) || undefined,
    shopName: safeExtractString(raw.shopName ?? raw.shop_name ?? shopObj?.name, '') || undefined,
    warehouseId: extractIdString(raw.warehouseId ?? raw.warehouse_id ?? whObj?._id) || undefined,
    warehouseName: safeExtractString(
      raw.warehouseName ?? raw.warehouse_name ?? whObj?.name,
      '',
    ) || undefined,
    assignedBy: safeExtractString(raw.assignedByName ?? raw.assignedBy, '') || undefined,
    createdAt: raw.createdAt || raw.created_at ? toIsoString(raw.createdAt ?? raw.created_at) : undefined,
    status: safeExtractString(raw.status, 'ACTIVE').toUpperCase(),
  };
}

export function mapRoleAssignmentsResponse(data: unknown): WarehouseRoleAssignment[] {
  const rows = extractArrayByKeys(data, ['assignments', 'roles', 'items', 'docs', 'list']);
  if (!rows) return [];
  return rows.map((raw, idx) => mapRoleAssignmentRecord(raw, idx));
}
