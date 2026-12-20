export type WarehouseRole =
  | 'SUPER_ADMIN'
  | 'SHOP_OWNER'
  | 'WAREHOUSE_MANAGER'
  | 'WAREHOUSE_STAFF';

export type WarehouseStatus = 'ACTIVE' | 'INACTIVE';

export type ReceiptType = 'INBOUND' | 'OUTBOUND' | 'ADJUSTMENT';

export type TransferStatus = 'PENDING' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED';

export type TransferMode = 'standard' | 'quick';

export type MovementType =
  | 'INBOUND'
  | 'OUTBOUND'
  | 'ADJUSTMENT'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'RESERVE'
  | 'RELEASE'
  | string;

export interface WarehouseRoleAssignment {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  role: WarehouseRole;
  shopId?: string;
  shopName?: string;
  warehouseId?: string;
  warehouseName?: string;
  assignedBy?: string;
  createdAt?: string;
  status?: string;
}

export interface AssignUserRolePayload {
  userId: string;
  role: WarehouseRole;
  shopId?: string;
  warehouseId?: string;
}

export interface CreateWarehousePayload {
  shopId: string;
  name: string;
  code: string;
  address?: string;
  managerName?: string;
  managerId?: string;
  phone?: string;
  capacity?: number;
  status?: WarehouseStatus;
  description?: string;
}

export interface UpdateWarehousePayload {
  name?: string;
  code?: string;
  address?: string;
  managerName?: string;
  managerId?: string;
  phone?: string;
  capacity?: number;
  status?: WarehouseStatus;
  description?: string;
}

export interface WarehouseDetail {
  id: string;
  shopId: string;
  name: string;
  code: string;
  address: string;
  managerName?: string;
  managerId?: string;
  phone?: string;
  capacity: number;
  currentStockCount: number;
  status: WarehouseStatus;
  description?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface WarehouseStockSummary {
  warehouseId: string;
  totalSkus: number;
  totalProducts: number;
  totalQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalValue: number;
  capacity: number;
  utilizationPercent: number;
}

export interface WarehouseInventoryItem {
  id: string;
  warehouseId: string;
  productId: string;
  skuId?: string;
  sku: string;
  productName: string;
  thumbnail?: string;
  category?: string;
  quantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
  unitCost?: number;
  location?: string;
  updatedAt?: string;
}

export interface StockMovement {
  id: string;
  warehouseId: string;
  warehouseName?: string;
  productId?: string;
  skuId?: string;
  sku: string;
  productName: string;
  type: MovementType;
  quantityChange: number;
  beforeQuantity: number;
  afterQuantity: number;
  referenceType?: string;
  referenceId?: string;
  referenceCode?: string;
  reason?: string;
  note?: string;
  performedBy?: string;
  createdAt: string;
}

export interface WarehouseReceiptItem {
  productId?: string;
  skuId?: string;
  sku: string;
  productName?: string;
  quantity: number;
  systemQuantity?: number;
  actualQuantity?: number;
  variance?: number;
  unitCost?: number;
  note?: string;
}

export interface WarehouseReceipt {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName?: string;
  shopId?: string;
  type: ReceiptType;
  status: string;
  items: WarehouseReceiptItem[];
  totalItems: number;
  totalQuantity: number;
  totalValue?: number;
  supplierName?: string;
  destination?: string;
  referenceCode?: string;
  reason?: string;
  note?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateInboundPayload {
  items: Array<{
    productId?: string;
    skuId?: string;
    sku?: string;
    productName?: string;
    quantity: number;
    unitCost?: number;
    note?: string;
  }>;
  supplierName?: string;
  referenceCode?: string;
  reason?: string;
  note?: string;
}

export interface CreateOutboundPayload {
  items: Array<{
    productId?: string;
    skuId?: string;
    sku?: string;
    productName?: string;
    quantity: number;
    note?: string;
  }>;
  destination?: string;
  referenceCode?: string;
  reason?: string;
  note?: string;
}

export interface CreateStockAdjustmentPayload {
  items: Array<{
    productId?: string;
    skuId?: string;
    sku?: string;
    productName?: string;
    actualQuantity?: number;
    quantityChange?: number;
    systemQuantity?: number;
    note?: string;
  }>;
  reason: string;
  note?: string;
}

export interface StockTransferItem {
  productId?: string;
  skuId?: string;
  sku: string;
  productName?: string;
  quantity: number;
  receivedQuantity?: number;
  note?: string;
}

export interface StockTransfer {
  id: string;
  code: string;
  shopId: string;
  fromWarehouseId: string;
  fromWarehouseName?: string;
  fromWarehouseCode?: string;
  toWarehouseId: string;
  toWarehouseName?: string;
  toWarehouseCode?: string;
  status: TransferStatus;
  items: StockTransferItem[];
  totalQuantity: number;
  reason?: string;
  note?: string;
  cancelReason?: string;
  createdBy?: string;
  dispatchedBy?: string;
  receivedBy?: string;
  createdAt: string;
  dispatchedAt?: string;
  receivedAt?: string;
  cancelledAt?: string;
}

export interface CreateStockTransferPayload {
  shopId: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  items: Array<{
    productId?: string;
    skuId?: string;
    sku?: string;
    productName?: string;
    quantity: number;
    note?: string;
  }>;
  reason?: string;
  note?: string;
}

export type QuickStockTransferPayload = CreateStockTransferPayload;

export interface WarehouseQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  type?: string;
  fromDate?: string;
  toDate?: string;
  sku?: string;
}
