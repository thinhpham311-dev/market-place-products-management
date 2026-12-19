import ApiService from "../ApiService";
import { getApiKeyHeaders } from "../BaseService";
import { Product } from "@/types/product";
import { CreateSpuPayload, SpuListQueryParams } from "./types";
import {
  buildSpuActionData,
  buildUpdateSpuPayload,
  resolveSpuTargetIds,
} from "./payloads";

function buildSpuListParams(
  params?: SpuListQueryParams | Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!params) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      clean[k] = v;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export async function apiCreateSpu(
  payload: CreateSpuPayload | Record<string, unknown>,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/product/spu/create",
    method: "post",
    data: payload,
    headers: getApiKeyHeaders(),
  });
}

export async function apiUpdateSpu(
  productOrId: Product | string,
  payload?: Partial<Product> | Record<string, unknown>,
) {
  const { primaryId, fallbackId } = resolveSpuTargetIds(productOrId);
  const dataPayload =
    payload && "product_name" in payload
      ? payload
      : payload
        ? buildUpdateSpuPayload(
            payload as Partial<Product> & Record<string, unknown>,
          )
        : {};

  return ApiService.fetchData<Record<string, unknown>>({
    url: `/product/spu/update/${encodeURIComponent(primaryId)}`,
    method: "patch",
    data: buildSpuActionData(primaryId, fallbackId, dataPayload),
    headers: getApiKeyHeaders(),
  });
}

export async function apiPublishSpu(
  productOrId: Product | string,
  payload?: Record<string, unknown>,
) {
  const { primaryId, fallbackId } = resolveSpuTargetIds(productOrId);
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/product/spu/publish/${encodeURIComponent(primaryId)}`,
    method: "post",
    data: buildSpuActionData(primaryId, fallbackId, payload),
    headers: getApiKeyHeaders(),
  });
}

export async function apiUnpublishSpu(
  productOrId: Product | string,
  payload?: Record<string, unknown>,
) {
  const { primaryId, fallbackId } = resolveSpuTargetIds(productOrId);
  return ApiService.fetchData<Record<string, unknown>>({
    url: `/product/spu/unpublish/${encodeURIComponent(primaryId)}`,
    method: "post",
    data: buildSpuActionData(primaryId, fallbackId, payload),
    headers: getApiKeyHeaders(),
  });
}

export async function apiGetAllSpuList(
  params?: SpuListQueryParams | Record<string, unknown>,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/product/spu/all/list",
    method: "get",
    params: buildSpuListParams(params),
    headers: getApiKeyHeaders(),
  });
}

export async function apiGetDraftedSpuList(
  params?: SpuListQueryParams | Record<string, unknown>,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/product/spu/drafted/list",
    method: "get",
    params: buildSpuListParams(params),
    headers: getApiKeyHeaders(),
  });
}

export async function apiGetPublishedSpuList(
  params?: SpuListQueryParams | Record<string, unknown>,
) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/product/spu/published/list",
    method: "get",
    params: buildSpuListParams(params),
    headers: getApiKeyHeaders(),
  });
}
