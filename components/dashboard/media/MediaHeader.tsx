'use client';

import React from 'react';
import {
  EndpointFetchStatus,
  formatFileBytes,
} from '@/services/CloudinaryService';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { MEDIA_ROOT_SENTINEL } from './mediaTypes';

interface MediaHeaderProps {
  cloudName: string;
  statuses: {
    folders: EndpointFetchStatus;
    images: EndpointFetchStatus;
    assets: EndpointFetchStatus;
  } | null;
  foldersCount: number;
  totalCount: number;
  visibleCount: number;
  totalLoadedBytes: number;
  selectedFolder: string;
  directSubfoldersCount: number;
  errorBanner: string | null;
  isLoading: boolean;
  isUploading: boolean;
  uploadProgress: { completed: number; total: number } | null;
  isDragActive: boolean;
  onRefresh: () => void;
  onTriggerUpload: () => void;
  onDismissError: () => void;
}

export const MediaHeader: React.FC<MediaHeaderProps> = ({
  cloudName,
  statuses,
  foldersCount,
  totalCount,
  visibleCount,
  totalLoadedBytes,
  selectedFolder,
  directSubfoldersCount,
  errorBanner,
  isLoading,
  isUploading,
  uploadProgress,
  isDragActive,
  onRefresh,
  onTriggerUpload,
  onDismissError,
}) => {
  return (
    <>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-lg shadow-indigo-500/20 shrink-0">
            <Icons.Cloud size={22} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Thư viện ảnh Cloudinary
              </h1>
              {cloudName && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                  cloud: {cloudName}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Đồng bộ toàn bộ thư mục &amp; tệp ảnh từ{' '}
              <code className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                /v1/api/upload/folders
              </code>
              ,{' '}
              <code className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                /v1/api/upload/images
              </code>{' '}
              và{' '}
              <code className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                /v1/api/upload/assets
              </code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={onRefresh}
            leftIcon={
              <Icons.RefreshCw
                size={15}
                className={isLoading ? 'animate-spin' : ''}
              />
            }
          >
            Làm mới
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isUploading}
            disabled={isUploading}
            onClick={onTriggerUpload}
            leftIcon={<Icons.Upload size={15} />}
          >
            {isUploading && uploadProgress
              ? `Đang tải (${uploadProgress.completed}/${uploadProgress.total})...`
              : 'Tải ảnh lên'}
          </Button>
        </div>
      </div>

      {/* Live API Endpoints Status Bar */}
      {statuses && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {(
            [
              { label: 'Folders', status: statuses.folders, unit: 'thư mục' },
              { label: 'Images', status: statuses.images, unit: 'ảnh' },
              { label: 'Assets', status: statuses.assets, unit: 'tài nguyên' },
            ] as const
          ).map(({ label, status, unit }) => (
            <div
              key={status.endpoint}
              title={status.error || `${status.endpoint}: ${status.count} ${unit}`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium ${
                status.ok
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  status.ok ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className="font-mono">{status.endpoint}</span>
              <span className="opacity-80">
                {status.ok ? `(${status.count} ${unit})` : `(${label} lỗi)`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tổng thư mục</span>
            <Icons.Folder size={16} className="text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {foldersCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Từ /upload/folders &amp; assets</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tổng tệp hình ảnh</span>
            <Icons.ImageIcon size={16} className="text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {totalCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Đang hiển thị {visibleCount} tệp
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Dung lượng hiển thị</span>
            <Icons.Cloud size={16} className="text-sky-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
            {formatFileBytes(totalLoadedBytes)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Tổng từ {visibleCount} tệp đang lọc
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Thư mục hiện tại</span>
            <Icons.FolderOpen size={16} className="text-emerald-500" />
          </div>
          <p
            className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-2 truncate"
            title={selectedFolder || 'Tất cả thư mục'}
          >
            {selectedFolder === MEDIA_ROOT_SENTINEL
              ? '/ (Thư mục gốc)'
              : selectedFolder
                ? `/${selectedFolder}`
                : 'Tất cả thư mục'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {directSubfoldersCount} thư mục con trực tiếp
          </p>
        </div>
      </div>

      {/* Error Banner */}
      {errorBanner && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-medium">
          <div className="flex items-start gap-2 min-w-0">
            <Icons.AlertCircle size={16} className="shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-bold">Một số API Cloudinary trả về lỗi:</p>
              <p className="font-mono text-[11px] break-words opacity-90">{errorBanner}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <Button type="button" size="sm" variant="outline" onClick={onRefresh}>
              Thử lại
            </Button>
            <button
              type="button"
              onClick={onDismissError}
              className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
            >
              <Icons.X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Drag-and-drop overlay indicator */}
      {isDragActive && (
        <div className="p-6 rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 text-center space-y-1">
          <Icons.Upload size={26} className="mx-auto text-indigo-600 dark:text-indigo-400" />
          <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
            Thả hình ảnh vào đây để tải lên qua /v1/api/upload/image?file
            {selectedFolder && selectedFolder !== MEDIA_ROOT_SENTINEL
              ? ` (thư mục: ${selectedFolder})`
              : ''}
          </p>
        </div>
      )}
    </>
  );
};
