import ApiService from "../ApiService";
import { getApiKeyHeaders } from "../BaseService";
import {
  AssignUserRolePayload,
  CreateInboundPayload,
  CreateOutboundPayload,
  CreateStockAdjustmentPayload,
  CreateStockTransferPayload,
  QuickStockTransferPayload,
  CreateWarehousePayload,
  UpdateWarehousePayload,
  WarehouseQueryParams,
} from "@/types/warehouse";

function buildHeaders(silentError = true): Record<string, string> {
  return {
    ...getApiKeyHeaders(),
    ...(silentError ? { "x-silent-error": "1" } : {}),
  };
}

/* ==========================================
   1. Role Assignment within hierarchy
   ========================================== */

export async function apiAssignUserRole(payload: AssignUserRolePayload) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/warehouse/assign-role",
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiGetUserAssignments(userId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/user-assignments/${encodeURIComponent(userId)}`,
    method: "get",
    headers: buildHeaders(true),
  });
}

export async function apiRevokeUserAssignment(assignmentId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/assignments/${encodeURIComponent(assignmentId)}`,
    method: "delete",
    headers: buildHeaders(true),
  });
}

/* ==========================================
   2. Stock Transfers (Điều chuyển kho)
   ========================================== */

export async function apiCreateStockTransfer(payload: CreateStockTransferPayload) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/warehouse/transfers",
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiQuickStockTransfer(payload: QuickStockTransferPayload) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/warehouse/transfers/quick",
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiGetTransfersByShop(
  shopId: string,
  params?: WarehouseQueryParams,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/transfers/shop/${encodeURIComponent(shopId)}`,
    method: "get",
    params,
    headers: buildHeaders(true),
  });
}

export async function apiGetTransferById(transferId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/transfers/${encodeURIComponent(transferId)}`,
    method: "get",
    headers: buildHeaders(true),
  });
}

export async function apiDispatchStockTransfer(
  transferId: string,
  payload?: Record<string, unknown>,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/transfers/${encodeURIComponent(transferId)}/dispatch`,
    method: "post",
    data: payload || {},
    headers: buildHeaders(true),
  });
}

export async function apiReceiveStockTransfer(
  transferId: string,
  payload?: Record<string, unknown>,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/transfers/${encodeURIComponent(transferId)}/receive`,
    method: "post",
    data: payload || {},
    headers: buildHeaders(true),
  });
}

export async function apiCancelStockTransfer(
  transferId: string,
  payload?: { reason?: string; cancelReason?: string },
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/transfers/${encodeURIComponent(transferId)}/cancel`,
    method: "post",
    data: payload || {},
    headers: buildHeaders(true),
  });
}

/* ==========================================
   3. Warehouse Receipts (Phiếu Nhập/Xuất)
   ========================================== */

export async function apiGetReceiptById(receiptId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/receipts/${encodeURIComponent(receiptId)}`,
    method: "get",
    headers: buildHeaders(true),
  });
}

/* ==========================================
   4. Warehouse Master Data CRUD
   ========================================== */

export async function apiCreateWarehouse(payload: CreateWarehousePayload) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/warehouse",
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiGetWarehousesByShop(
  shopId: string,
  params?: WarehouseQueryParams,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/shop/${encodeURIComponent(shopId)}`,
    method: "get",
    params,
    headers: buildHeaders(true),
  });
}

export async function apiGetWarehouseById(warehouseId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}`,
    method: "get",
    headers: buildHeaders(true),
  });
}

export async function apiUpdateWarehouse(
  warehouseId: string,
  payload: UpdateWarehousePayload,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}`,
    method: "patch",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiDeleteWarehouse(warehouseId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}`,
    method: "delete",
    headers: buildHeaders(true),
  });
}

/* ==========================================
   5. Warehouse Inventory, Summary & Movements
   ========================================== */

export async function apiGetWarehouseInventory(
  warehouseId: string,
  params?: WarehouseQueryParams,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/inventory`,
    method: "get",
    params: { ...params, _t: Date.now() },
    headers: {
      ...buildHeaders(true),
      "Cache-Control": "no-cache",
    },
  });
}

export async function apiGetWarehouseStockSummary(warehouseId: string) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/summary`,
    method: "get",
    params: { _t: Date.now() },
    headers: {
      ...buildHeaders(true),
      "Cache-Control": "no-cache",
    },
  });
}

export async function apiGetStockMovements(
  warehouseId: string,
  params?: WarehouseQueryParams,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/movements`,
    method: "get",
    params,
    headers: buildHeaders(true),
  });
}

export async function apiGetWarehouseReceipts(
  warehouseId: string,
  params?: WarehouseQueryParams,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/receipts`,
    method: "get",
    params,
    headers: buildHeaders(true),
  });
}

/* ==========================================
   6. Warehouse Stock Operations
   ========================================== */

export async function apiCreateInboundReceipt(
  warehouseId: string,
  payload: CreateInboundPayload,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/inbound`,
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiCreateOutboundReceipt(
  warehouseId: string,
  payload: CreateOutboundPayload,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/outbound`,
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}

export async function apiCreateStockAdjustment(
  warehouseId: string,
  payload: CreateStockAdjustmentPayload,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/warehouse/${encodeURIComponent(warehouseId)}/adjustment`,
    method: "post",
    data: payload,
    headers: buildHeaders(true),
  });
}
