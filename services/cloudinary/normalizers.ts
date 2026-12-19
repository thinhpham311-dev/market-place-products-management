import { isRecord } from "@/lib/utils/extract";
import {
  AssetSourceKey,
  CloudinaryFolder,
  CloudinaryFolderTreeNode,
  CloudinaryImageAsset,
  ENVELOPE_KEYS,
  FOLDER_ARRAY_KEYS,
  NESTED_FOLDER_CHILD_KEYS,
  RESOURCE_ARRAY_KEYS,
} from "./types";

function isHttpUrl(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://");
}

export function buildCloudinaryThumbUrl(secureUrl: string, size = 420): string {
  if (!secureUrl) return "";
  const marker = "/image/upload/";
  const idx = secureUrl.indexOf(marker);
  if (idx === -1) return secureUrl;
  const after = secureUrl.slice(idx + marker.length);
  if (after.startsWith("c_") || after.startsWith("w_") || after.startsWith("f_")) {
    return secureUrl;
  }
  return `${secureUrl.slice(0, idx + marker.length)}c_limit,w_${size},h_${size},q_auto,f_auto/${after}`;
}

export function extractCloudNameFromUrl(url: string): string | undefined {
  const match = url.match(/res\.cloudinary\.com\/([^/]+)\//i);
  return match?.[1] || undefined;
}

function deriveFolderFromPublicId(publicId: string): string {
  const clean = publicId.replace(/^\/+/, "");
  if (!clean || clean.startsWith("http://") || clean.startsWith("https://")) {
    return "";
  }
  const lastSlash = clean.lastIndexOf("/");
  return lastSlash > 0 ? clean.slice(0, lastSlash) : "";
}

function deriveFileName(
  raw: Record<string, unknown>,
  publicId: string,
  url: string,
): string {
  const explicitName =
    (typeof raw.display_name === "string" && raw.display_name.trim()) ||
    (typeof raw.displayName === "string" && raw.displayName.trim()) ||
    (typeof raw.filename === "string" && raw.filename.trim()) ||
    (typeof raw.fileName === "string" && raw.fileName.trim()) ||
    (typeof raw.original_filename === "string" && raw.original_filename.trim()) ||
    (typeof raw.originalFilename === "string" && raw.originalFilename.trim()) ||
    (typeof raw.name === "string" && raw.name.trim());
  if (explicitName) return explicitName;

  const cleanId = publicId.replace(/^\/+/, "");
  if (cleanId && !cleanId.startsWith("http")) {
    const parts = cleanId.split("/");
    return parts[parts.length - 1] || cleanId;
  }

  const urlClean = url.split("?")[0];
  return urlClean.split("/").pop() || "image";
}

function unwrapEnvelope(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;
  for (const key of ENVELOPE_KEYS) {
    if (key in payload && payload[key] !== undefined && payload[key] !== null) {
      return payload[key];
    }
  }
  return payload;
}

export function extractCursorAndTotal(payload: unknown): {
  nextCursor: string | null;
  totalCount: number | null;
  cloudName?: string;
} {
  let nextCursor: string | null = null;
  let totalCount: number | null = null;
  let cloudName: string | undefined;

  const inspect = (obj: unknown, depth = 0) => {
    if (depth > 3 || !isRecord(obj)) return;
    const rawCursor = obj.next_cursor ?? obj.nextCursor ?? obj.cursor;
    if (!nextCursor && typeof rawCursor === "string" && rawCursor.trim()) {
      nextCursor = rawCursor.trim();
    }
    const rawTotal = obj.total_count ?? obj.totalCount ?? obj.total;
    if (totalCount === null && typeof rawTotal === "number" && Number.isFinite(rawTotal)) {
      totalCount = rawTotal;
    }
    const rawCloud = obj.cloud_name ?? obj.cloudName;
    if (!cloudName && typeof rawCloud === "string" && rawCloud.trim()) {
      cloudName = rawCloud.trim();
    }
    for (const key of ENVELOPE_KEYS) {
      if (isRecord(obj[key])) {
        inspect(obj[key], depth + 1);
      }
    }
  };

  inspect(payload);
  return { nextCursor, totalCount, cloudName };
}

export function normalizeCloudinaryFolder(
  raw: unknown,
  parentPath = "",
): CloudinaryFolder | null {
  if (typeof raw === "string") {
    const clean = raw.replace(/^\/+|\/+$/g, "").trim();
    if (!clean || isHttpUrl(clean)) return null;
    const fullPath =
      parentPath && !clean.includes("/") ? `${parentPath}/${clean}` : clean;
    const parts = fullPath.split("/");
    return { name: parts[parts.length - 1], path: fullPath };
  }

  if (!isRecord(raw)) return null;

  if (
    (isHttpUrl(raw.secure_url) ||
      isHttpUrl(raw.secureUrl) ||
      isHttpUrl(raw.image_url) ||
      isHttpUrl(raw.imageUrl) ||
      isHttpUrl(raw.url)) &&
    !("folders" in raw) &&
    !("subfolders" in raw) &&
    !("children" in raw)
  ) {
    return null;
  }

  const candidatePath =
    raw.path ??
    raw.full_path ??
    raw.fullPath ??
    raw.folder_path ??
    raw.folderPath ??
    raw.folder ??
    raw.name ??
    "";

  if (isHttpUrl(candidatePath)) return null;

  const rawPath = String(candidatePath).replace(/^\/+|\/+$/g, "").trim();
  if (!rawPath) return null;

  const fullPath =
    parentPath && !rawPath.includes("/") && !rawPath.startsWith(`${parentPath}/`)
      ? `${parentPath}/${rawPath}`
      : rawPath;

  const parts = fullPath.split("/");
  const name =
    typeof raw.name === "string" && raw.name.trim()
      ? raw.name.trim()
      : parts[parts.length - 1];

  const externalId =
    typeof raw.external_id === "string" && raw.external_id.trim()
      ? raw.external_id.trim()
      : typeof raw.externalId === "string" && raw.externalId.trim()
        ? raw.externalId.trim()
        : undefined;

  return {
    name,
    path: fullPath,
    ...(externalId ? { externalId } : {}),
  };
}

export function normalizeCloudinaryResource(
  raw: unknown,
  source: AssetSourceKey,
  fallbackFolder = "",
): CloudinaryImageAsset | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!isHttpUrl(trimmed)) return null;
    const cleanUrl = trimmed.split("?")[0];
    const fileName = cleanUrl.split("/").pop() || "image";
    const extMatch = fileName.match(/\.([a-zA-Z0-9]{2,5})$/);
    return {
      assetId: trimmed,
      publicId: trimmed,
      fileName,
      folder: fallbackFolder.replace(/^\/+|\/+$/g, ""),
      format: extMatch ? extMatch[1].toLowerCase() : "image",
      resourceType: "image",
      width: 0,
      height: 0,
      bytes: 0,
      url: trimmed,
      secureUrl: trimmed,
      thumbUrl: buildCloudinaryThumbUrl(trimmed),
      createdAt: "",
      tags: [],
      sources: [source],
    };
  }

  if (!isRecord(raw)) return null;

  const candidateUrls = [
    raw.secure_url,
    raw.secureUrl,
    raw.image_url,
    raw.imageUrl,
    raw.img_url,
    raw.imgUrl,
    raw.asset_url,
    raw.assetUrl,
    raw.cloudinary_url,
    raw.cloudinaryUrl,
    raw.url,
    raw.file_url,
    raw.fileUrl,
    raw.link,
    raw.src,
    raw.thumb_url,
    raw.thumbUrl,
    raw.thumbnail_url,
    raw.thumbnail,
    isHttpUrl(raw.path) ? raw.path : undefined,
  ];

  const firstValidUrl = candidateUrls.find(
    (u): u is string => typeof u === "string" && Boolean(u.trim()),
  );
  if (!firstValidUrl) return null;

  const finalSecureUrl = firstValidUrl.trim();
  const url =
    (typeof raw.url === "string" && raw.url.trim()) || finalSecureUrl;

  const publicId = String(
    raw.public_id ?? raw.publicId ?? raw.id ?? raw._id ?? finalSecureUrl,
  ).trim();

  const rawFolder =
    (typeof raw.asset_folder === "string" && raw.asset_folder.trim()) ||
    (typeof raw.assetFolder === "string" && raw.assetFolder.trim()) ||
    (typeof raw.folder === "string" && raw.folder.trim()) ||
    (typeof raw.folderName === "string" && raw.folderName.trim()) ||
    fallbackFolder ||
    deriveFolderFromPublicId(publicId);

  const normalizedFolder = rawFolder.replace(/^\/+|\/+$/g, "");

  const cleanUrl = finalSecureUrl.split("?")[0];
  const extMatch = cleanUrl.match(/\.([a-zA-Z0-9]{2,5})$/);
  const formatFromUrl = extMatch ? extMatch[1].toLowerCase() : "";

  const format = String(raw.format ?? formatFromUrl ?? "image").toLowerCase();
  const thumbUrl =
    (typeof raw.thumb_url === "string" && raw.thumb_url.trim()) ||
    (typeof raw.thumbUrl === "string" && raw.thumbUrl.trim()) ||
    (typeof raw.thumbnail_url === "string" && raw.thumbnail_url.trim()) ||
    buildCloudinaryThumbUrl(finalSecureUrl);

  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === "string" && Boolean(t.trim()))
    : [];

  return {
    assetId: String(raw.asset_id ?? raw.assetId ?? publicId),
    publicId,
    fileName: deriveFileName(raw, publicId, finalSecureUrl),
    folder: normalizedFolder,
    format,
    resourceType: String(raw.resource_type ?? raw.resourceType ?? "image"),
    width: Number(raw.width) || 0,
    height: Number(raw.height) || 0,
    bytes: Number(raw.bytes ?? raw.size) || 0,
    url,
    secureUrl: finalSecureUrl,
    thumbUrl,
    createdAt: String(raw.created_at ?? raw.createdAt ?? ""),
    tags,
    sources: [source],
  };
}

export function extractFoldersFromPayload(payload: unknown): CloudinaryFolder[] {
  const folderMap = new Map<string, CloudinaryFolder>();

  const addFolder = (item: unknown, parentPath = "", depth = 0) => {
    if (depth > 6) return;
    const normalized = normalizeCloudinaryFolder(item, parentPath);
    if (normalized) {
      if (!folderMap.has(normalized.path)) {
        folderMap.set(normalized.path, normalized);
      }
      if (isRecord(item)) {
        for (const childKey of NESTED_FOLDER_CHILD_KEYS) {
          const childVal = item[childKey];
          if (Array.isArray(childVal)) {
            for (const child of childVal) {
              addFolder(child, normalized.path, depth + 1);
            }
          }
        }
      }
    }
  };

  const visit = (node: unknown, depth = 0) => {
    if (depth > 5 || node === null || node === undefined) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        addFolder(item, "", 0);
      }
      return;
    }
    if (!isRecord(node)) return;

    for (const key of FOLDER_ARRAY_KEYS) {
      const candidate = node[key];
      if (Array.isArray(candidate)) {
        for (const item of candidate) {
          addFolder(item, "", 0);
        }
        if (
          folderMap.size > 0 &&
          (key === "folders" ||
            key === "directories" ||
            key === "subfolders" ||
            key === "sub_folders")
        ) {
          return;
        }
      }
    }

    const unwrapped = unwrapEnvelope(node);
    if (unwrapped !== node) {
      visit(unwrapped, depth + 1);
    }
  };

  visit(payload);
  return Array.from(folderMap.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export function extractResourcesFromPayload(
  payload: unknown,
  source: AssetSourceKey,
): CloudinaryImageAsset[] {
  const collected: CloudinaryImageAsset[] = [];
  const seenRefs = new WeakSet<object>();

  const collectArray = (arr: unknown[], fallbackFolder = "") => {
    for (const item of arr) {
      const normalized = normalizeCloudinaryResource(item, source, fallbackFolder);
      if (normalized) {
        collected.push(normalized);
      }
    }
  };

  const visit = (node: unknown, depth = 0, inheritedFolder = "") => {
    if (depth > 6 || node === null || node === undefined) return;

    if (Array.isArray(node)) {
      collectArray(node, inheritedFolder);
      return;
    }

    if (!isRecord(node)) return;
    if (seenRefs.has(node)) return;
    seenRefs.add(node);

    const asSingle = normalizeCloudinaryResource(node, source, inheritedFolder);
    if (asSingle) {
      collected.push(asSingle);
      return;
    }

    for (const key of RESOURCE_ARRAY_KEYS) {
      const candidate = node[key];
      if (Array.isArray(candidate)) {
        collectArray(candidate, inheritedFolder);
      }
    }

    for (const folderKey of ["folders", "directories", "groups", "subfolders"] as const) {
      const groups = node[folderKey];
      if (Array.isArray(groups)) {
        for (const group of groups) {
          if (!isRecord(group)) continue;
          const groupFolder = String(
            group.path ?? group.full_path ?? group.folder ?? group.name ?? inheritedFolder,
          ).trim();
          for (const resKey of RESOURCE_ARRAY_KEYS) {
            if (Array.isArray(group[resKey])) {
              collectArray(group[resKey] as unknown[], groupFolder);
            }
          }
          for (const childKey of NESTED_FOLDER_CHILD_KEYS) {
            if (Array.isArray(group[childKey])) {
              for (const child of group[childKey] as unknown[]) {
                visit(child, depth + 1, groupFolder);
              }
            }
          }
        }
      }
    }

    for (const envKey of ENVELOPE_KEYS) {
      if (envKey in node && node[envKey] !== undefined && node[envKey] !== null) {
        visit(node[envKey], depth + 1, inheritedFolder);
      }
    }

    if (collected.length === 0) {
      const skipKeys = new Set([
        "status",
        "code",
        "statusCode",
        "message",
        "next_cursor",
        "nextCursor",
        "total_count",
        "totalCount",
        "errors",
        ...ENVELOPE_KEYS,
        ...RESOURCE_ARRAY_KEYS,
      ]);

      for (const [key, val] of Object.entries(node)) {
        if (skipKeys.has(key)) continue;
        if (Array.isArray(val)) {
          collectArray(val, inheritedFolder || key);
        } else if (isRecord(val)) {
          visit(val, depth + 1, inheritedFolder || key);
        }
      }
    }
  };

  visit(payload);
  return collected;
}

export function deriveFoldersFromAssets(
  resources: CloudinaryImageAsset[],
): CloudinaryFolder[] {
  const folderMap = new Map<string, CloudinaryFolder>();
  for (const asset of resources) {
    if (!asset.folder) continue;
    const segments = asset.folder.split("/").filter(Boolean);
    let current = "";
    for (const seg of segments) {
      current = current ? `${current}/${seg}` : seg;
      if (!folderMap.has(current)) {
        folderMap.set(current, { name: seg, path: current });
      }
    }
  }
  return Array.from(folderMap.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export function mergeCloudinaryFolders(
  ...folderLists: CloudinaryFolder[][]
): CloudinaryFolder[] {
  const map = new Map<string, CloudinaryFolder>();
  for (const list of folderLists) {
    for (const folder of list) {
      if (!folder.path) continue;
      const segments = folder.path.split("/").filter(Boolean);
      let acc = "";
      for (let i = 0; i < segments.length; i++) {
        acc = acc ? `${acc}/${segments[i]}` : segments[i];
        const existing = map.get(acc);
        const isLeaf = i === segments.length - 1;
        if (!existing) {
          map.set(acc, {
            name: isLeaf ? folder.name || segments[i] : segments[i],
            path: acc,
            ...(isLeaf && folder.externalId ? { externalId: folder.externalId } : {}),
          });
        } else if (isLeaf && folder.externalId && !existing.externalId) {
          existing.externalId = folder.externalId;
        }
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export function mergeCloudinaryAssets(
  ...assetLists: CloudinaryImageAsset[][]
): CloudinaryImageAsset[] {
  const map = new Map<string, CloudinaryImageAsset>();

  for (const list of assetLists) {
    for (const asset of list) {
      const key = (asset.publicId || asset.secureUrl).trim();
      if (!key) continue;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          ...asset,
          sources: Array.from(new Set(asset.sources)),
        });
      } else {
        const mergedSources = Array.from(
          new Set<AssetSourceKey>([...existing.sources, ...asset.sources]),
        );
        map.set(key, {
          ...existing,
          assetId: existing.assetId || asset.assetId,
          fileName: existing.fileName || asset.fileName,
          folder: existing.folder || asset.folder,
          format:
            existing.format && existing.format !== "image"
              ? existing.format
              : asset.format,
          width: existing.width || asset.width,
          height: existing.height || asset.height,
          bytes: existing.bytes || asset.bytes,
          url: existing.url || asset.url,
          secureUrl: existing.secureUrl || asset.secureUrl,
          thumbUrl: existing.thumbUrl || asset.thumbUrl,
          createdAt: existing.createdAt || asset.createdAt,
          tags: existing.tags.length > 0 ? existing.tags : asset.tags,
          sources: mergedSources,
        });
      }
    }
  }

  return Array.from(map.values());
}

export function buildCloudinaryFolderTree(
  folders: CloudinaryFolder[],
): CloudinaryFolderTreeNode[] {
  const nodeMap = new Map<string, CloudinaryFolderTreeNode>();

  const ensureNode = (fullPath: string, externalId?: string): CloudinaryFolderTreeNode => {
    const clean = fullPath.replace(/^\/+|\/+$/g, "").trim();
    const existing = nodeMap.get(clean);
    if (existing) {
      if (externalId && !existing.externalId) existing.externalId = externalId;
      return existing;
    }

    const segments = clean.split("/").filter(Boolean);
    const name = segments[segments.length - 1] || clean;
    const node: CloudinaryFolderTreeNode = {
      name,
      path: clean,
      depth: Math.max(0, segments.length - 1),
      children: [],
      ...(externalId ? { externalId } : {}),
    };
    nodeMap.set(clean, node);

    if (segments.length > 1) {
      const parentPath = segments.slice(0, -1).join("/");
      const parent = ensureNode(parentPath);
      if (!parent.children.some((c) => c.path === node.path)) {
        parent.children.push(node);
      }
    }

    return node;
  };

  for (const folder of folders) {
    if (!folder.path) continue;
    ensureNode(folder.path, folder.externalId);
  }

  const sortRecursive = (nodes: CloudinaryFolderTreeNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    for (const node of nodes) {
      sortRecursive(node.children);
    }
  };

  const roots = Array.from(nodeMap.values()).filter((n) => n.depth === 0);
  sortRecursive(roots);
  return roots;
}

export function formatFileBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value >= 10 || unitIdx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIdx]}`;
}
