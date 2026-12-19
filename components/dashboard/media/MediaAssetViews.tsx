'use client';

import React from 'react';
import {
  CloudinaryFolder,
  CloudinaryImageAsset,
  formatFileBytes,
} from '@/services/CloudinaryService';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Icons } from '@/components/ui/Icons';
import {
  formatMediaDateLabel,
  MEDIA_ROOT_SENTINEL,
  MediaSortMode,
  MediaSourceFilter,
  MediaViewMode,
} from './mediaTypes';

interface MediaAssetViewsProps {
  selectedFolder: string;
  breadcrumbs: Array<{ name: string; path: string }>;
  sourceFilter: MediaSourceFilter;
  onSourceFilterChange: (filter: MediaSourceFilter) => void;
  sourceCounts: { all: number; assets: number; images: number };
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  formatFilter: string;
  onFormatFilterChange: (val: string) => void;
  availableFormats: string[];
  sortMode: MediaSortMode;
  onSortModeChange: (val: MediaSortMode) => void;
  viewMode: MediaViewMode;
  onViewModeChange: (val: MediaViewMode) => void;
  directSubfolders: CloudinaryFolder[];
  folderItemCounts: Record<string, number>;
  visibleResources: CloudinaryImageAsset[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMorePages: boolean;
  copiedId: string | null;
  selectedIds: string[];
  deletingIds: Record<string, boolean>;
  onSelectFolder: (path: string) => void;
  onPreviewAsset: (asset: CloudinaryImageAsset) => void;
  onCopyUrl: (asset: CloudinaryImageAsset) => void;
  onDeleteAsset: (asset: CloudinaryImageAsset) => void;
  onToggleSelectAsset: (publicId: string) => void;
  onToggleSelectAllVisible: () => void;
  onClearSelection: () => void;
  onBulkDeleteSelected: () => void;
  onTriggerUpload: () => void;
  onLoadMore: () => void;
}

export const MediaAssetViews: React.FC<MediaAssetViewsProps> = ({
  selectedFolder,
  breadcrumbs,
  sourceFilter,
  onSourceFilterChange,
  sourceCounts,
  searchInput,
  onSearchInputChange,
  formatFilter,
  onFormatFilterChange,
  availableFormats,
  sortMode,
  onSortModeChange,
  viewMode,
  onViewModeChange,
  directSubfolders,
  folderItemCounts,
  visibleResources,
  isLoading,
  isLoadingMore,
  hasMorePages,
  copiedId,
  selectedIds,
  deletingIds,
  onSelectFolder,
  onPreviewAsset,
  onCopyUrl,
  onDeleteAsset,
  onToggleSelectAsset,
  onToggleSelectAllVisible,
  onClearSelection,
  onBulkDeleteSelected,
  onTriggerUpload,
  onLoadMore,
}) => {
  const allVisibleSelected =
    visibleResources.length > 0 &&
    visibleResources.every((item) => selectedIds.includes(item.publicId));
  const someVisibleSelected =
    visibleResources.some((item) => selectedIds.includes(item.publicId)) &&
    !allVisibleSelected;
  return (
    <section className="lg:col-span-9 space-y-4">
      {/* Breadcrumbs, Source Tabs & Controls Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => onSelectFolder('')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                selectedFolder === ''
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icons.Cloud size={13} />
              <span>Cloudinary</span>
            </button>

            {selectedFolder === MEDIA_ROOT_SENTINEL && (
              <>
                <Icons.ChevronRight size={13} className="text-slate-400" />
                <span className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold">
                  Thư mục gốc (Root)
                </span>
              </>
            )}

            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.path}>
                  <Icons.ChevronRight size={13} className="text-slate-400" />
                  <button
                    type="button"
                    onClick={() => onSelectFolder(crumb.path)}
                    className={`px-2 py-1 rounded-lg font-mono transition-colors cursor-pointer ${
                      isLast
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px] self-start md:self-auto">
            {(
              [
                { id: 'all', label: `Tất cả (${sourceCounts.all})` },
                { id: 'assets', label: `Assets (${sourceCounts.assets})` },
                { id: 'images', label: `Images (${sourceCounts.images})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSourceFilterChange(tab.id)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                  sourceFilter === tab.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search, Filter, Sort, View Toggle */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Icons.Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Tìm kiếm tên tệp, public_id, thư mục, tags..."
              className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-8 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => onSearchInputChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <Icons.X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={formatFilter}
              onChange={(e) => onFormatFilterChange(e.target.value)}
              aria-label="Lọc định dạng"
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="all">Mọi định dạng</option>
              {availableFormats.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt.toUpperCase()}
                </option>
              ))}
            </select>

            <select
              value={sortMode}
              onChange={(e) => onSortModeChange(e.target.value as MediaSortMode)}
              aria-label="Sắp xếp"
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="newest">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
              <option value="name">Tên A → Z</option>
              <option value="size">Dung lượng lớn nhất</option>
            </select>

            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => onViewModeChange('grid')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
                title="Chế độ lưới"
              >
                <Icons.Grid size={15} />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('list')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
                title="Chế độ danh sách"
              >
                <Icons.List size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Direct Subfolders Quick Cards */}
      {directSubfolders.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Thư mục con ({directSubfolders.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {directSubfolders.map((folder) => {
              const count = folderItemCounts[folder.path];
              return (
                <button
                  key={folder.path}
                  type="button"
                  onClick={() => onSelectFolder(folder.path)}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-xs transition-all text-left cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Icons.Folder size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {folder.name}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400 truncate">
                      {count ? `${count} tệp • ` : ''}/{folder.path}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Files Section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-3">
            {visibleResources.length > 0 && !isLoading && (
              <Checkbox
                size="sm"
                checked={allVisibleSelected}
                indeterminate={someVisibleSelected}
                onChange={onToggleSelectAllVisible}
                aria-label="Chọn tất cả hình ảnh đang hiển thị"
              />
            )}
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tệp hình ảnh ({visibleResources.length})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60">
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  Đã chọn {selectedIds.length}
                </span>
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Bỏ chọn
                </button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={onBulkDeleteSelected}
                  leftIcon={<Icons.Trash2 size={12} />}
                >
                  Xóa ({selectedIds.length})
                </Button>
              </div>
            )}

            {selectedFolder && selectedFolder !== MEDIA_ROOT_SENTINEL && (
              <button
                type="button"
                onClick={() => {
                  const parent = selectedFolder.includes('/')
                    ? selectedFolder.slice(0, selectedFolder.lastIndexOf('/'))
                    : '';
                  onSelectFolder(parent);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                <Icons.ChevronLeft size={14} />
                Quay lại thư mục cha
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          viewMode === 'list' ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto custom-scrollbar shadow-xs animate-pulse">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="p-3">Hình ảnh</th>
                    <th className="p-3">Thư mục</th>
                    <th className="p-3">Nguồn API</th>
                    <th className="p-3">Định dạng</th>
                    <th className="p-3">Kích thước</th>
                    <th className="p-3">Dung lượng</th>
                    <th className="p-3">Ngày tạo</th>
                    <th className="p-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx}>
                      <td className="p-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-10 h-10 rounded-lg bg-slate-200/80 dark:bg-slate-800 shrink-0" />
                          <div className="space-y-1.5 flex-1">
                            <div className="h-3 w-36 rounded bg-slate-200/80 dark:bg-slate-800" />
                            <div className="h-2.5 w-24 rounded bg-slate-200/60 dark:bg-slate-800" />
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="h-3 w-20 rounded bg-slate-200/70 dark:bg-slate-800" />
                      </td>
                      <td className="p-3">
                        <div className="h-5 w-14 rounded-md bg-slate-200/70 dark:bg-slate-800" />
                      </td>
                      <td className="p-3">
                        <div className="h-5 w-10 rounded-md bg-slate-200/70 dark:bg-slate-800" />
                      </td>
                      <td className="p-3">
                        <div className="h-3 w-16 rounded bg-slate-200/70 dark:bg-slate-800" />
                      </td>
                      <td className="p-3">
                        <div className="h-3 w-14 rounded bg-slate-200/70 dark:bg-slate-800" />
                      </td>
                      <td className="p-3">
                        <div className="h-3 w-20 rounded bg-slate-200/70 dark:bg-slate-800" />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <div className="w-7 h-7 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
                          <div className="w-7 h-7 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden animate-pulse"
                >
                  <div className="aspect-square bg-slate-200/70 dark:bg-slate-800" />
                  <div className="p-3 space-y-2">
                    <div className="h-3 w-3/4 rounded bg-slate-200/80 dark:bg-slate-800" />
                    <div className="h-2.5 w-1/2 rounded bg-slate-200/60 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          )
        ) : visibleResources.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
              <Icons.ImageIcon size={24} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Không có tệp hình ảnh nào
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {searchInput || formatFilter !== 'all' || sourceFilter !== 'all'
                  ? 'Thử xóa bộ lọc tìm kiếm hoặc chọn thư mục khác.'
                  : 'Kéo thả hoặc nhấn nút Tải ảnh lên để thêm ảnh mới vào Cloudinary.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {(searchInput || formatFilter !== 'all' || sourceFilter !== 'all') && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onSearchInputChange('');
                    onFormatFilterChange('all');
                    onSourceFilterChange('all');
                  }}
                >
                  Xóa bộ lọc
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onTriggerUpload}
                leftIcon={<Icons.Upload size={14} />}
              >
                Tải ảnh lên
              </Button>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
            {visibleResources.map((asset) => {
              const isCopied = copiedId === asset.publicId;
              const isSelected = selectedIds.includes(asset.publicId);
              const isDeleting = Boolean(deletingIds[asset.publicId]);
              return (
                <div
                  key={asset.publicId}
                  className={`group rounded-2xl bg-white dark:bg-slate-900 border shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col ${
                    isSelected
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500'
                  } ${isDeleting ? 'opacity-60 pointer-events-none' : ''}`}
                >
                  <div
                    onClick={() => onPreviewAsset(asset)}
                    className="relative aspect-square bg-slate-100 dark:bg-slate-800/80 overflow-hidden cursor-pointer"
                  >
                    <img
                      src={asset.thumbUrl || asset.secureUrl}
                      alt={asset.fileName}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-2 left-2 z-10 flex items-center gap-1.5"
                    >
                      <Checkbox
                        size="sm"
                        checked={isSelected}
                        onChange={() => onToggleSelectAsset(asset.publicId)}
                        aria-label={`Chọn ${asset.fileName}`}
                        boxClassName="shadow-sm bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs"
                      />
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-mono font-bold uppercase backdrop-blur-xs">
                        {asset.format}
                      </span>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-end gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => onPreviewAsset(asset)}
                        className="p-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-800 cursor-pointer shadow-xs"
                        title="Xem chi tiết"
                      >
                        <Icons.Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyUrl(asset)}
                        className={`p-1.5 rounded-lg cursor-pointer shadow-xs ${
                          isCopied
                            ? 'bg-emerald-500 text-white'
                            : 'bg-white/90 hover:bg-white text-slate-800'
                        }`}
                        title="Sao chép URL"
                      >
                        {isCopied ? <Icons.Check size={13} /> : <Icons.Copy size={13} />}
                      </button>
                      <a
                        href={asset.secureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-800 shadow-xs"
                        title="Mở ảnh gốc"
                      >
                        <Icons.ExternalLink size={13} />
                      </a>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => onDeleteAsset(asset)}
                        className="p-1.5 rounded-lg bg-rose-500/95 hover:bg-rose-600 text-white cursor-pointer shadow-xs disabled:opacity-50"
                        title="Xóa ảnh khỏi Cloudinary"
                      >
                        {isDeleting ? (
                          <span className="block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Icons.Trash2 size={13} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                    <div>
                      <p
                        className="text-xs font-semibold text-slate-900 dark:text-white truncate"
                        title={asset.fileName}
                      >
                        {asset.fileName}
                      </p>
                      <p
                        className="text-[10px] font-mono text-slate-400 truncate mt-0.5"
                        title={asset.folder || '/'}
                      >
                        {asset.folder ? `/${asset.folder}` : '/ (root)'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span>
                        {asset.width && asset.height
                          ? `${asset.width}×${asset.height}`
                          : '—'}
                      </span>
                      <span className="font-mono">{formatFileBytes(asset.bytes)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto custom-scrollbar shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="p-3 w-9">
                    <Checkbox
                      size="sm"
                      checked={allVisibleSelected}
                      indeterminate={someVisibleSelected}
                      onChange={onToggleSelectAllVisible}
                      aria-label="Chọn tất cả"
                    />
                  </th>
                  <th className="p-3">Hình ảnh</th>
                  <th className="p-3">Thư mục</th>
                  <th className="p-3">Nguồn API</th>
                  <th className="p-3">Định dạng</th>
                  <th className="p-3">Kích thước</th>
                  <th className="p-3">Dung lượng</th>
                  <th className="p-3">Ngày tạo</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleResources.map((asset) => {
                  const isCopied = copiedId === asset.publicId;
                  const isSelected = selectedIds.includes(asset.publicId);
                  const isDeleting = Boolean(deletingIds[asset.publicId]);
                  return (
                    <tr
                      key={asset.publicId}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      } ${isDeleting ? 'opacity-50' : ''}`}
                    >
                      <td className="p-3">
                        <Checkbox
                          size="sm"
                          checked={isSelected}
                          onChange={() => onToggleSelectAsset(asset.publicId)}
                          aria-label={`Chọn ${asset.fileName}`}
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <img
                            src={asset.thumbUrl || asset.secureUrl}
                            alt={asset.fileName}
                            loading="lazy"
                            onClick={() => onPreviewAsset(asset)}
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">
                              {asset.fileName}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400 truncate max-w-[220px]">
                              {asset.publicId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {asset.folder ? (
                          <button
                            type="button"
                            onClick={() => onSelectFolder(asset.folder)}
                            className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                          >
                            <Icons.Folder size={12} className="text-amber-500" />
                            <span>{asset.folder}</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">/</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1">
                          {asset.sources.map((src) => (
                            <span
                              key={src}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                                src === 'assets'
                                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300'
                                  : 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300'
                              }`}
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold uppercase">
                          {asset.format}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {asset.width && asset.height
                          ? `${asset.width}×${asset.height}`
                          : '—'}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {formatFileBytes(asset.bytes)}
                      </td>
                      <td className="p-3 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatMediaDateLabel(asset.createdAt)}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onPreviewAsset(asset)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                            title="Xem chi tiết"
                          >
                            <Icons.Eye size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onCopyUrl(asset)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              isCopied
                                ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                                : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
                            }`}
                            title="Sao chép URL"
                          >
                            {isCopied ? <Icons.Check size={14} /> : <Icons.Copy size={14} />}
                          </button>
                          <a
                            href={asset.secureUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                            title="Mở ảnh gốc"
                          >
                            <Icons.ExternalLink size={14} />
                          </a>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => onDeleteAsset(asset)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                            title="Xóa ảnh khỏi Cloudinary"
                          >
                            {isDeleting ? (
                              <span className="block w-3.5 h-3.5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <Icons.Trash2 size={14} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {hasMorePages && (
          <div className="flex justify-center pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={isLoadingMore}
              disabled={isLoadingMore}
              onClick={onLoadMore}
            >
              {isLoadingMore ? 'Đang tải thêm...' : 'Tải thêm hình ảnh'}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
};
