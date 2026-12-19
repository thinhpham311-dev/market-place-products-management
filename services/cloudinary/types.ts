export const UPLOAD_FOLDERS_ENDPOINT = "/upload/folders";
export const UPLOAD_IMAGES_ENDPOINT = "/upload/images";
export const UPLOAD_ASSETS_ENDPOINT = "/upload/assets";

export type AssetSourceKey = "images" | "assets";

export interface CloudinaryFolder {
  name: string;
  path: string;
  externalId?: string;
}

export interface CloudinaryFolderTreeNode extends CloudinaryFolder {
  depth: number;
  children: CloudinaryFolderTreeNode[];
}

export interface CloudinaryImageAsset {
  assetId: string;
  publicId: string;
  fileName: string;
  folder: string;
  format: string;
  resourceType: string;
  width: number;
  height: number;
  bytes: number;
  url: string;
  secureUrl: string;
  thumbUrl: string;
  createdAt: string;
  tags: string[];
  sources: AssetSourceKey[];
}

export interface EndpointFetchStatus {
  endpoint: string;
  ok: boolean;
  count: number;
  nextCursor: string | null;
  statusCode?: number;
  error?: string;
}

export interface CombinedCloudinaryData {
  folders: CloudinaryFolder[];
  resources: CloudinaryImageAsset[];
  totalCount: number;
  nextCursor: {
    images: string | null;
    assets: string | null;
  };
  statuses: {
    folders: EndpointFetchStatus;
    images: EndpointFetchStatus;
    assets: EndpointFetchStatus;
  };
  cloudName?: string;
}

export interface UploadListQueryParams {
  folder?: string;
  path?: string;
  prefix?: string;
  q?: string;
  next_cursor?: string;
  max_results?: number;
}

export const FOLDER_ARRAY_KEYS = [
  "folders",
  "directories",
  "subfolders",
  "sub_folders",
  "dirs",
  "items",
  "list",
  "results",
  "data",
] as const;

export const RESOURCE_ARRAY_KEYS = [
  "resources",
  "images",
  "assets",
  "files",
  "media",
  "items",
  "list",
  "results",
  "docs",
  "data",
] as const;

export const NESTED_FOLDER_CHILD_KEYS = [
  "children",
  "subfolders",
  "folders",
  "sub_folders",
] as const;

export const ENVELOPE_KEYS = ["metadata", "data", "result", "payload"] as const;
