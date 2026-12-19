'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiFetchAllCloudinaryMedia,
  apiFetchMoreCloudinaryMedia,
  buildCloudinaryFolderTree,
  CloudinaryFolder,
  CloudinaryImageAsset,
  EndpointFetchStatus,
  mergeCloudinaryAssets,
  mergeCloudinaryFolders,
} from '@/services/CloudinaryService';
import { apiUploadImages } from '@/services/UploadService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useHydrated } from '@/store/StoreProvider';
import { showErrorToast, showToast } from '@/store/slices/uiSlice';
import {
  MEDIA_ROOT_SENTINEL,
  MediaSortMode,
  MediaSourceFilter,
  MediaViewMode,
} from './mediaTypes';

export function useCloudinaryMedia() {
  const dispatch = useAppDispatch();
  const isHydrated = useHydrated();
  const signedIn = useAppSelector((s) => s.auth.session.signedIn);
  const accessToken = useAppSelector((s) => s.auth.session.token);

  const [cloudName, setCloudName] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [folders, setFolders] = useState<CloudinaryFolder[]>([]);
  const [resources, setResources] = useState<CloudinaryImageAsset[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [nextCursor, setNextCursor] = useState<{
    images: string | null;
    assets: string | null;
  }>({ images: null, assets: null });
  const [statuses, setStatuses] = useState<{
    folders: EndpointFetchStatus;
    images: EndpointFetchStatus;
    assets: EndpointFetchStatus;
  } | null>(null);

  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [folderSearch, setFolderSearch] = useState<string>('');

  const [sourceFilter, setSourceFilter] = useState<MediaSourceFilter>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<MediaSortMode>('newest');
  const [viewMode, setViewMode] = useState<MediaViewMode>('grid');

  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string>('');
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [isDragActive, setIsDragActive] = useState<boolean>(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<CloudinaryImageAsset | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const authSessionKey = `${isHydrated ? '1' : '0'}:${signedIn ? '1' : '0'}:${accessToken || ''}`;
  const currentRequestKey = `${authSessionKey}::${selectedFolder}::${debouncedQuery}::${refreshTick}`;
  const isLoading = !isHydrated || loadedRequestKey !== currentRequestKey;

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    const reqKey = `${authSessionKey}::${selectedFolder}::${debouncedQuery}::${refreshTick}`;

    apiFetchAllCloudinaryMedia({
      folder: selectedFolder || undefined,
      query: debouncedQuery || undefined,
    })
      .then((data) => {
        if (cancelled) return;
        setStatuses(data.statuses);
        if (data.cloudName) setCloudName(data.cloudName);

        setFolders((prev) =>
          selectedFolder ? mergeCloudinaryFolders(prev, data.folders) : data.folders
        );
        setResources(data.resources);
        setTotalCount(data.totalCount);
        setNextCursor(data.nextCursor);

        const failedEndpoints = [
          data.statuses.folders,
          data.statuses.images,
          data.statuses.assets,
        ].filter((st) => !st.ok);

        if (failedEndpoints.length > 0) {
          setErrorBanner(
            failedEndpoints
              .map((st) => `${st.endpoint}: ${st.error || 'Lỗi không xác định'}`)
              .join(' | ')
          );
        } else {
          setErrorBanner(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorBanner(
          getApiErrorMessage(
            err,
            'Không thể tải danh sách thư mục và hình ảnh từ Cloudinary.'
          )
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedRequestKey(reqKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isHydrated, authSessionKey, selectedFolder, debouncedQuery, refreshTick]);

  const hasMorePages = Boolean(nextCursor.images || nextCursor.assets);

  const handleLoadMore = useCallback(async () => {
    if (!hasMorePages || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const more = await apiFetchMoreCloudinaryMedia({
        folder: selectedFolder || undefined,
        query: debouncedQuery || undefined,
        imagesCursor: nextCursor.images,
        assetsCursor: nextCursor.assets,
        maxResults: 60,
      });

      setResources((prev) => mergeCloudinaryAssets(prev, more.resources));
      if (more.folders.length > 0) {
        setFolders((prev) => mergeCloudinaryFolders(prev, more.folders));
      }
      setNextCursor(more.nextCursor);
    } catch (err: unknown) {
      setErrorBanner(
        getApiErrorMessage(err, 'Không thể tải thêm hình ảnh từ Cloudinary.')
      );
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMorePages, isLoadingMore, selectedFolder, debouncedQuery, nextCursor]);

  const folderTree = useMemo(() => buildCloudinaryFolderTree(folders), [folders]);

  const filteredFolders = useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter(
      (f) => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
    );
  }, [folders, folderSearch]);

  const directSubfolders = useMemo(() => {
    if (selectedFolder === MEDIA_ROOT_SENTINEL) return [];
    if (!selectedFolder) {
      return folders.filter((f) => !f.path.includes('/'));
    }
    const prefix = `${selectedFolder}/`;
    return folders.filter((f) => {
      if (!f.path.startsWith(prefix)) return false;
      const rest = f.path.slice(prefix.length);
      return rest.length > 0 && !rest.includes('/');
    });
  }, [folders, selectedFolder]);

  const folderItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    let rootCount = 0;
    for (const item of resources) {
      if (!item.folder) {
        rootCount += 1;
        continue;
      }
      const segments = item.folder.split('/').filter(Boolean);
      let acc = '';
      for (const seg of segments) {
        acc = acc ? `${acc}/${seg}` : seg;
        counts[acc] = (counts[acc] || 0) + 1;
      }
    }
    counts[MEDIA_ROOT_SENTINEL] = rootCount;
    return counts;
  }, [resources]);

  const sourceCounts = useMemo(() => {
    let assets = 0;
    let images = 0;
    for (const item of resources) {
      if (item.sources.includes('assets')) assets += 1;
      if (item.sources.includes('images')) images += 1;
    }
    return { all: resources.length, assets, images };
  }, [resources]);

  const availableFormats = useMemo(() => {
    const set = new Set<string>();
    for (const item of resources) {
      if (item.format) set.add(item.format.toLowerCase());
    }
    return Array.from(set).sort();
  }, [resources]);

  const visibleResources = useMemo(() => {
    let list = [...resources];

    if (selectedFolder === MEDIA_ROOT_SENTINEL) {
      list = list.filter((item) => !item.folder);
    } else if (selectedFolder) {
      list = list.filter(
        (item) =>
          item.folder === selectedFolder ||
          item.folder.startsWith(`${selectedFolder}/`)
      );
    }

    if (sourceFilter !== 'all') {
      list = list.filter((item) => item.sources.includes(sourceFilter));
    }

    if (formatFilter !== 'all') {
      list = list.filter((item) => item.format.toLowerCase() === formatFilter);
    }

    const q = searchInput.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (item) =>
          item.fileName.toLowerCase().includes(q) ||
          item.publicId.toLowerCase().includes(q) ||
          item.folder.toLowerCase().includes(q) ||
          item.format.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    switch (sortMode) {
      case 'oldest':
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        break;
      case 'name':
        list.sort((a, b) => a.fileName.localeCompare(b.fileName));
        break;
      case 'size':
        list.sort((a, b) => b.bytes - a.bytes);
        break;
      case 'newest':
      default:
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        break;
    }

    return list;
  }, [resources, selectedFolder, sourceFilter, formatFilter, searchInput, sortMode]);

  const totalLoadedBytes = useMemo(
    () => visibleResources.reduce((sum, item) => sum + (item.bytes || 0), 0),
    [visibleResources]
  );

  const breadcrumbs = useMemo(() => {
    if (!selectedFolder || selectedFolder === MEDIA_ROOT_SENTINEL) return [];
    const parts = selectedFolder.split('/').filter(Boolean);
    return parts.map((name, idx) => ({
      name,
      path: parts.slice(0, idx + 1).join('/'),
    }));
  }, [selectedFolder]);

  const handleSelectFolder = useCallback((folderPath: string) => {
    setSelectedFolder(folderPath);
    if (folderPath && folderPath !== MEDIA_ROOT_SENTINEL) {
      const parts = folderPath.split('/');
      const nextExpanded: Record<string, boolean> = {};
      let acc = '';
      for (const p of parts) {
        acc = acc ? `${acc}/${p}` : p;
        nextExpanded[acc] = true;
      }
      setExpandedFolders((prev) => ({ ...prev, ...nextExpanded }));
    }
  }, []);

  const toggleExpandFolder = useCallback((path: string) => {
    setExpandedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  }, []);

  const handleCopyUrl = useCallback(
    async (asset: CloudinaryImageAsset, textToCopy?: string) => {
      const value = textToCopy || asset.secureUrl;
      try {
        await navigator.clipboard.writeText(value);
        setCopiedId(asset.publicId);
        dispatch(
          showToast({ message: 'Đã sao chép đường dẫn ảnh vào clipboard!', type: 'success' })
        );
        setTimeout(() => {
          setCopiedId((curr) => (curr === asset.publicId ? null : curr));
        }, 2000);
      } catch {
        dispatch(showErrorToast('Không thể sao chép vào clipboard.'));
      }
    },
    [dispatch]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[] | null) => {
      if (!fileList || isUploading) return;
      const files = Array.from(fileList).filter((f) => f && f.size > 0);
      if (files.length === 0) return;

      const targetFolder =
        selectedFolder && selectedFolder !== MEDIA_ROOT_SENTINEL ? selectedFolder : undefined;

      setIsUploading(true);
      setUploadProgress({ completed: 0, total: files.length });

      try {
        const { uploaded, errors } = await apiUploadImages(files, {
          folderName: targetFolder,
          onProgress: (completed, total) => setUploadProgress({ completed, total }),
        });

        if (uploaded.length > 0) {
          dispatch(
            showToast({
              message: `Đã tải lên ${uploaded.length}/${files.length} ảnh vào Cloudinary!`,
              type: errors.length > 0 ? 'warning' : 'success',
            })
          );
          triggerRefresh();
        }

        if (errors.length > 0) {
          const firstErr = `${errors[0].fileName}: ${errors[0].message}`;
          dispatch(
            showErrorToast(
              errors.length > 1
                ? `${firstErr} (+${errors.length - 1} tệp lỗi)`
                : firstErr
            )
          );
        }
      } finally {
        setIsUploading(false);
        setUploadProgress(null);
      }
    },
    [dispatch, isUploading, selectedFolder, triggerRefresh]
  );

  return {
    cloudName,
    errorBanner,
    setErrorBanner,
    folders,
    resources,
    totalCount,
    statuses,
    selectedFolder,
    expandedFolders,
    folderSearch,
    setFolderSearch,
    sourceFilter,
    setSourceFilter,
    searchInput,
    setSearchInput,
    formatFilter,
    setFormatFilter,
    sortMode,
    setSortMode,
    viewMode,
    setViewMode,
    isLoading,
    isLoadingMore,
    isUploading,
    uploadProgress,
    isDragActive,
    setIsDragActive,
    copiedId,
    previewAsset,
    setPreviewAsset,
    hasMorePages,
    folderTree,
    filteredFolders,
    directSubfolders,
    folderItemCounts,
    sourceCounts,
    availableFormats,
    visibleResources,
    totalLoadedBytes,
    breadcrumbs,
    triggerRefresh,
    handleLoadMore,
    handleSelectFolder,
    toggleExpandFolder,
    handleCopyUrl,
    handleUploadFiles,
  };
}
