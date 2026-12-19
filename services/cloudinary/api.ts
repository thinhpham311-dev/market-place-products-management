import ApiService from "../ApiService";
import { getApiKeyHeaders } from "../BaseService";
import { getApiErrorMessage } from "@/lib/http/handleAxiosError";
import { isRecord } from "@/lib/utils/extract";
import {
  AssetSourceKey,
  CloudinaryFolder,
  CloudinaryImageAsset,
  CombinedCloudinaryData,
  EndpointFetchStatus,
  UPLOAD_ASSETS_ENDPOINT,
  UPLOAD_FOLDERS_ENDPOINT,
  UPLOAD_IMAGES_ENDPOINT,
  UploadListQueryParams,
} from "./types";
import {
  deriveFoldersFromAssets,
  extractCloudNameFromUrl,
  extractCursorAndTotal,
  extractFoldersFromPayload,
  extractResourcesFromPayload,
  mergeCloudinaryAssets,
  mergeCloudinaryFolders,
} from "./normalizers";

function extractErrorDetails(reason: unknown, fallback: string): {
  statusCode?: number;
  message: string;
} {
  if (isRecord(reason)) {
    const errorsObj = isRecord(reason.errors) ? reason.errors : null;
    const statusCode =
      (errorsObj && typeof errorsObj.upstreamStatus === "number"
        ? errorsObj.upstreamStatus
        : undefined) ??
      (typeof reason.status === "number"
        ? reason.status
        : isRecord(reason.response) && typeof reason.response.status === "number"
          ? reason.response.status
          : undefined);
    const respData =
      isRecord(reason.response) && isRecord(reason.response.data)
        ? reason.response.data
        : null;
    const rawMessage =
      (errorsObj && typeof errorsObj.rawMessage === "string" && errorsObj.rawMessage.trim()) ||
      (respData && typeof respData.rawMessage === "string" && respData.rawMessage.trim()) ||
      (respData && typeof respData.message === "string" && respData.message.trim()) ||
      (typeof reason.message === "string" && reason.message.trim()) ||
      "";
    if (rawMessage) {
      return {
        statusCode,
        message: statusCode ? `[HTTP ${statusCode}] ${rawMessage}` : rawMessage,
      };
    }
  }
  return { message: getApiErrorMessage(reason, fallback) };
}

function buildCleanParams(
  params?: UploadListQueryParams,
): Record<string, string | number> | undefined {
  if (!params) return undefined;
  const clean: Record<string, string | number> = {};
  if (params.folder) clean.folder = params.folder;
  if (params.path) clean.path = params.path;
  if (params.prefix) clean.prefix = params.prefix;
  if (params.q?.trim()) clean.q = params.q.trim();
  if (params.next_cursor) clean.next_cursor = params.next_cursor;
  if (params.max_results) clean.max_results = params.max_results;
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export async function apiGetUploadFolders(params?: UploadListQueryParams) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: UPLOAD_FOLDERS_ENDPOINT,
    method: "get",
    params: buildCleanParams(params),
    headers: getApiKeyHeaders(),
  });
}

export async function apiGetUploadImages(params?: UploadListQueryParams) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: UPLOAD_IMAGES_ENDPOINT,
    method: "get",
    params: buildCleanParams(params),
    headers: getApiKeyHeaders(),
  });
}

export async function apiGetUploadAssets(params?: UploadListQueryParams) {
  return ApiService.fetchData<Record<string, unknown>>({
    url: UPLOAD_ASSETS_ENDPOINT,
    method: "get",
    params: buildCleanParams(params),
    headers: getApiKeyHeaders(),
  });
}

/**
 * Fetches folders, images, and assets in parallel from:
 * - /v1/api/upload/folders
 * - /v1/api/upload/images
 * - /v1/api/upload/assets
 */
export async function apiFetchAllCloudinaryMedia(options: {
  folder?: string;
  query?: string;
  maxResults?: number;
} = {}): Promise<CombinedCloudinaryData> {
  const folderParam =
    options.folder && options.folder !== "__root__" ? options.folder : undefined;

  const folderParams: UploadListQueryParams | undefined = folderParam
    ? { folder: folderParam }
    : undefined;

  const resourceParams: UploadListQueryParams | undefined =
    folderParam || options.query?.trim() || options.maxResults
      ? {
          ...(folderParam ? { folder: folderParam } : {}),
          ...(options.query?.trim() ? { q: options.query.trim() } : {}),
          ...(options.maxResults ? { max_results: options.maxResults } : {}),
        }
      : undefined;

  const [foldersResult, imagesResult, assetsResult] = await Promise.allSettled([
    apiGetUploadFolders(folderParams),
    apiGetUploadImages(resourceParams),
    apiGetUploadAssets(resourceParams),
  ]);

  let foldersFromFoldersApi: CloudinaryFolder[] = [];
  let foldersFromAssetsApi: CloudinaryFolder[] = [];
  let imagesList: CloudinaryImageAsset[] = [];
  let assetsList: CloudinaryImageAsset[] = [];

  let imagesNextCursor: string | null = null;
  let assetsNextCursor: string | null = null;
  let reportedTotal: number | null = null;
  let detectedCloudName: string | undefined;

  const foldersStatus: EndpointFetchStatus = {
    endpoint: "/v1/api/upload/folders",
    ok: false,
    count: 0,
    nextCursor: null,
  };
  if (foldersResult.status === "fulfilled") {
    const payload = foldersResult.value.data;
    foldersFromFoldersApi = extractFoldersFromPayload(payload);
    const meta = extractCursorAndTotal(payload);
    if (meta.cloudName) detectedCloudName = meta.cloudName;
    foldersStatus.ok = true;
    foldersStatus.count = foldersFromFoldersApi.length;
    foldersStatus.nextCursor = meta.nextCursor;
  } else {
    const detail = extractErrorDetails(
      foldersResult.reason,
      "Không thể gọi /v1/api/upload/folders",
    );
    foldersStatus.statusCode = detail.statusCode;
    foldersStatus.error = detail.message;
  }

  const imagesStatus: EndpointFetchStatus = {
    endpoint: "/v1/api/upload/images",
    ok: false,
    count: 0,
    nextCursor: null,
  };
  if (imagesResult.status === "fulfilled") {
    const payload = imagesResult.value.data;
    imagesList = extractResourcesFromPayload(payload, "images");
    const meta = extractCursorAndTotal(payload);
    imagesNextCursor = meta.nextCursor;
    if (meta.totalCount !== null) reportedTotal = meta.totalCount;
    if (!detectedCloudName && meta.cloudName) detectedCloudName = meta.cloudName;
    imagesStatus.ok = true;
    imagesStatus.count = imagesList.length;
    imagesStatus.nextCursor = meta.nextCursor;
  } else {
    const detail = extractErrorDetails(
      imagesResult.reason,
      "Không thể gọi /v1/api/upload/images",
    );
    imagesStatus.statusCode = detail.statusCode;
    imagesStatus.error = detail.message;
  }

  const assetsStatus: EndpointFetchStatus = {
    endpoint: "/v1/api/upload/assets",
    ok: false,
    count: 0,
    nextCursor: null,
  };
  if (assetsResult.status === "fulfilled") {
    const payload = assetsResult.value.data;
    assetsList = extractResourcesFromPayload(payload, "assets");
    foldersFromAssetsApi = extractFoldersFromPayload(payload);
    const meta = extractCursorAndTotal(payload);
    assetsNextCursor = meta.nextCursor;
    if (meta.totalCount !== null) {
      reportedTotal = Math.max(reportedTotal ?? 0, meta.totalCount);
    }
    if (!detectedCloudName && meta.cloudName) detectedCloudName = meta.cloudName;
    assetsStatus.ok = true;
    assetsStatus.count = assetsList.length;
    assetsStatus.nextCursor = meta.nextCursor;
  } else {
    const detail = extractErrorDetails(
      assetsResult.reason,
      "Không thể gọi /v1/api/upload/assets",
    );
    assetsStatus.statusCode = detail.statusCode;
    assetsStatus.error = detail.message;
  }

  const mergedResources = mergeCloudinaryAssets(assetsList, imagesList);
  const derivedFolders = deriveFoldersFromAssets(mergedResources);
  const mergedFolders = mergeCloudinaryFolders(
    foldersFromFoldersApi,
    foldersFromAssetsApi,
    derivedFolders,
  );

  if (!detectedCloudName) {
    for (const item of mergedResources) {
      const fromUrl = extractCloudNameFromUrl(item.secureUrl);
      if (fromUrl) {
        detectedCloudName = fromUrl;
        break;
      }
    }
  }

  return {
    folders: mergedFolders,
    resources: mergedResources,
    totalCount: Math.max(reportedTotal ?? 0, mergedResources.length),
    nextCursor: {
      images: imagesNextCursor,
      assets: assetsNextCursor,
    },
    statuses: {
      folders: foldersStatus,
      images: imagesStatus,
      assets: assetsStatus,
    },
    cloudName: detectedCloudName,
  };
}

export async function apiFetchMoreCloudinaryMedia(options: {
  folder?: string;
  query?: string;
  imagesCursor?: string | null;
  assetsCursor?: string | null;
  maxResults?: number;
}): Promise<{
  resources: CloudinaryImageAsset[];
  folders: CloudinaryFolder[];
  nextCursor: { images: string | null; assets: string | null };
}> {
  const folderParam =
    options.folder && options.folder !== "__root__" ? options.folder : undefined;

  const tasks: Array<Promise<unknown>> = [];
  const taskKinds: AssetSourceKey[] = [];

  if (options.imagesCursor) {
    taskKinds.push("images");
    tasks.push(
      apiGetUploadImages({
        ...(folderParam ? { folder: folderParam } : {}),
        ...(options.query?.trim() ? { q: options.query.trim() } : {}),
        next_cursor: options.imagesCursor,
        ...(options.maxResults ? { max_results: options.maxResults } : {}),
      }),
    );
  }

  if (options.assetsCursor) {
    taskKinds.push("assets");
    tasks.push(
      apiGetUploadAssets({
        ...(folderParam ? { folder: folderParam } : {}),
        ...(options.query?.trim() ? { q: options.query.trim() } : {}),
        next_cursor: options.assetsCursor,
        ...(options.maxResults ? { max_results: options.maxResults } : {}),
      }),
    );
  }

  const settled = await Promise.allSettled(tasks);
  let nextImagesCursor: string | null = null;
  let nextAssetsCursor: string | null = null;
  const newLists: CloudinaryImageAsset[][] = [];
  const newFolders: CloudinaryFolder[][] = [];

  settled.forEach((res, idx) => {
    const kind = taskKinds[idx];
    if (res.status !== "fulfilled") return;
    const data = (res.value as { data: unknown }).data;
    const items = extractResourcesFromPayload(data, kind);
    newLists.push(items);
    const meta = extractCursorAndTotal(data);
    if (kind === "images") {
      nextImagesCursor = meta.nextCursor;
    } else {
      nextAssetsCursor = meta.nextCursor;
      newFolders.push(extractFoldersFromPayload(data));
    }
  });

  const mergedResources = mergeCloudinaryAssets(...newLists);
  const mergedFolders = mergeCloudinaryFolders(
    ...newFolders,
    deriveFoldersFromAssets(mergedResources),
  );

  return {
    resources: mergedResources,
    folders: mergedFolders,
    nextCursor: {
      images: nextImagesCursor,
      assets: nextAssetsCursor,
    },
  };
}

export async function apiDeleteCloudinaryImage(asset: {
  publicId: string;
  secureUrl?: string;
  resourceType?: string;
}) {
  const publicId = asset.publicId.trim();
  const resourceType = asset.resourceType?.trim() || "image";
  return ApiService.fetchData<Record<string, unknown>>({
    url: "/upload/image",
    method: "delete",
    params: {
      public_id: publicId,
      resource_type: resourceType,
    },
    data: {
      public_id: publicId,
      publicId,
      resource_type: resourceType,
      ...(asset.secureUrl ? { url: asset.secureUrl, secure_url: asset.secureUrl } : {}),
    },
    headers: getApiKeyHeaders(),
  });
}

export interface BatchDeleteCloudinaryResult {
  deletedIds: string[];
  errors: Array<{ publicId: string; fileName: string; message: string }>;
}

export async function apiDeleteCloudinaryImages(
  assets: Array<Pick<CloudinaryImageAsset, "publicId" | "fileName" | "secureUrl" | "resourceType">>,
): Promise<BatchDeleteCloudinaryResult> {
  const deletedIds: string[] = [];
  const errors: Array<{ publicId: string; fileName: string; message: string }> = [];

  for (const asset of assets) {
    try {
      await apiDeleteCloudinaryImage(asset);
      deletedIds.push(asset.publicId);
    } catch (err: unknown) {
      const detail = extractErrorDetails(
        err,
        `Không thể xóa tệp "${asset.fileName}".`,
      );
      errors.push({
        publicId: asset.publicId,
        fileName: asset.fileName,
        message: detail.message,
      });
    }
  }

  return { deletedIds, errors };
}
