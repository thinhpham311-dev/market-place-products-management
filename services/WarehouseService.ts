import {
  AssignUserRolePayload,
  CreateInboundPayload,
  CreateOutboundPayload,
  CreateStockAdjustmentPayload,
  CreateStockTransferPayload,
  QuickStockTransferPayload,
  CreateWarehousePayload,
  StockMovement,
  StockTransfer,
  UpdateWarehousePayload,
  WarehouseDetail,
  WarehouseInventoryItem,
  WarehouseQueryParams,
  WarehouseReceipt,
  WarehouseRoleAssignment,
  WarehouseStockSummary,
} from "@/types/warehouse";
import {
  apiAssignUserRole,
  apiCancelStockTransfer,
  apiCreateInboundReceipt,
  apiCreateOutboundReceipt,
  apiCreateStockAdjustment,
  apiCreateStockTransfer,
  apiQuickStockTransfer,
  apiCreateWarehouse,
  apiDeleteWarehouse,
  apiDispatchStockTransfer,
  apiGetReceiptById,
  apiGetStockMovements,
  apiGetTransferById,
  apiGetTransfersByShop,
  apiGetUserAssignments,
  apiGetWarehouseById,
  apiGetWarehouseInventory,
  apiGetWarehouseReceipts,
  apiGetWarehousesByShop,
  apiGetWarehouseStockSummary,
  apiReceiveStockTransfer,
  apiRevokeUserAssignment,
  apiUpdateWarehouse,
} from "./warehouse/api";
import {
  mapReceiptDetailResponse,
  mapReceiptsListResponse,
  mapRoleAssignmentRecord,
  mapRoleAssignmentsResponse,
  mapStockMovementsResponse,
  mapTransferDetailResponse,
  mapTransfersListResponse,
  mapWarehouseDetailResponse,
  mapWarehouseInventoryResponse,
  mapWarehouseListResponse,
  mapWarehouseSummaryResponse,
} from "./warehouse/mappers";
import { extractMetadataObject, isRecord } from "@/lib/utils/extract";

function assertApiSuccessResponse(data: unknown): void {
  if (!isRecord(data)) return;
  const code = Number(
    data.code ??
      data.statusCode ??
      (typeof data.status === "number" ? data.status : 0),
  );
  if (
    data.status === "error" ||
    data.success === false ||
    (Number.isFinite(code) && code >= 400)
  ) {
    const msg =
      typeof data.message === "string" && data.message.trim()
        ? data.message.trim()
        : `Yêu cầu thất bại (mã ${code || 400})`;
    const err = new Error(msg) as Error & {
      status?: number;
      response?: { status?: number; data?: unknown };
    };
    err.status = code >= 400 ? code : 400;
    err.response = { status: err.status, data };
    throw err;
  }
}

export const WarehouseService = {
  // 1. Role Assignment
  async assignUserRole(
    payload: AssignUserRolePayload,
  ): Promise<WarehouseRoleAssignment | null> {
    const res = await apiAssignUserRole(payload);
    const meta = extractMetadataObject(res.data);
    if (!meta) return null;
    const doc = isRecord(meta.assignment) ? meta.assignment : meta;
    return mapRoleAssignmentRecord(doc);
  },

  async getUserAssignments(userId: string): Promise<WarehouseRoleAssignment[]> {
    const res = await apiGetUserAssignments(userId);
    return mapRoleAssignmentsResponse(res.data);
  },

  async revokeUserAssignment(assignmentId: string): Promise<void> {
    await apiRevokeUserAssignment(assignmentId);
  },

  // 2. Stock Transfers
  async createStockTransfer(
    payload: CreateStockTransferPayload,
  ): Promise<StockTransfer | null> {
    const res = await apiCreateStockTransfer(payload);
    assertApiSuccessResponse(res.data);
    return mapTransferDetailResponse(res.data);
  },

  async quickStockTransfer(
    payload: QuickStockTransferPayload,
  ): Promise<StockTransfer | null> {
    const res = await apiQuickStockTransfer(payload);
    assertApiSuccessResponse(res.data);
    return mapTransferDetailResponse(res.data);
  },

  async getTransfersByShop(
    shopId: string,
    params?: WarehouseQueryParams,
  ): Promise<StockTransfer[]> {
    const res = await apiGetTransfersByShop(shopId, params);
    return mapTransfersListResponse(res.data);
  },

  async getTransferById(transferId: string): Promise<StockTransfer | null> {
    const res = await apiGetTransferById(transferId);
    return mapTransferDetailResponse(res.data);
  },

  async dispatchStockTransfer(
    transferId: string,
    payload?: Record<string, unknown>,
  ): Promise<StockTransfer | null> {
    const res = await apiDispatchStockTransfer(transferId, payload);
    return mapTransferDetailResponse(res.data);
  },

  async receiveStockTransfer(
    transferId: string,
    payload?: Record<string, unknown>,
  ): Promise<StockTransfer | null> {
    const res = await apiReceiveStockTransfer(transferId, payload);
    return mapTransferDetailResponse(res.data);
  },

  async cancelStockTransfer(
    transferId: string,
    payload?: { reason?: string; cancelReason?: string },
  ): Promise<StockTransfer | null> {
    const res = await apiCancelStockTransfer(transferId, payload);
    return mapTransferDetailResponse(res.data);
  },

  // 3. Warehouse Receipts
  async getReceiptById(receiptId: string): Promise<WarehouseReceipt | null> {
    const res = await apiGetReceiptById(receiptId);
    return mapReceiptDetailResponse(res.data);
  },

  async getWarehouseReceipts(
    warehouseId: string,
    params?: WarehouseQueryParams,
  ): Promise<WarehouseReceipt[]> {
    const res = await apiGetWarehouseReceipts(warehouseId, params);
    return mapReceiptsListResponse(res.data);
  },

  // 4. Warehouse Master Data CRUD
  async createWarehouse(
    payload: CreateWarehousePayload,
  ): Promise<WarehouseDetail | null> {
    const res = await apiCreateWarehouse(payload);
    return mapWarehouseDetailResponse(res.data);
  },

  async getWarehousesByShop(
    shopId: string,
    params?: WarehouseQueryParams,
  ): Promise<WarehouseDetail[]> {
    const res = await apiGetWarehousesByShop(shopId, params);
    return mapWarehouseListResponse(res.data);
  },

  async getWarehouseById(warehouseId: string): Promise<WarehouseDetail | null> {
    const res = await apiGetWarehouseById(warehouseId);
    return mapWarehouseDetailResponse(res.data);
  },

  async updateWarehouse(
    warehouseId: string,
    payload: UpdateWarehousePayload,
  ): Promise<WarehouseDetail | null> {
    const res = await apiUpdateWarehouse(warehouseId, payload);
    return mapWarehouseDetailResponse(res.data);
  },

  async deleteWarehouse(warehouseId: string): Promise<void> {
    await apiDeleteWarehouse(warehouseId);
  },

  // 5. Inventory, Summary & Movements
  async getWarehouseInventory(
    warehouseId: string,
    params?: WarehouseQueryParams,
  ): Promise<WarehouseInventoryItem[]> {
    const res = await apiGetWarehouseInventory(warehouseId, params);
    return mapWarehouseInventoryResponse(res.data, warehouseId);
  },

  async getWarehouseStockSummary(
    warehouseId: string,
  ): Promise<WarehouseStockSummary> {
    const res = await apiGetWarehouseStockSummary(warehouseId);
    return mapWarehouseSummaryResponse(res.data, warehouseId);
  },

  async getStockMovements(
    warehouseId: string,
    params?: WarehouseQueryParams,
  ): Promise<StockMovement[]> {
    const res = await apiGetStockMovements(warehouseId, params);
    return mapStockMovementsResponse(res.data, warehouseId);
  },

  // 6. Stock Operations
  async createInboundReceipt(
    warehouseId: string,
    payload: CreateInboundPayload,
  ): Promise<WarehouseReceipt | null> {
    const res = await apiCreateInboundReceipt(warehouseId, payload);
    return mapReceiptDetailResponse(res.data);
  },

  async createOutboundReceipt(
    warehouseId: string,
    payload: CreateOutboundPayload,
  ): Promise<WarehouseReceipt | null> {
    const res = await apiCreateOutboundReceipt(warehouseId, payload);
    return mapReceiptDetailResponse(res.data);
  },

  async createStockAdjustment(
    warehouseId: string,
    payload: CreateStockAdjustmentPayload,
  ): Promise<WarehouseReceipt | null> {
    const res = await apiCreateStockAdjustment(warehouseId, payload);
    return mapReceiptDetailResponse(res.data);
  },
};

export * from "./warehouse/api";
export * from "./warehouse/mappers";
export default WarehouseService;
