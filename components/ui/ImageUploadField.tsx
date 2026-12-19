'use client';

import React, { useRef, useState } from 'react';
import {
  apiUploadImage,
  apiUploadImageFromUrl,
  getUploadErrorMessage,
} from '@/services/UploadService';
import { useAppDispatch } from '@/store/hooks';
import { showToast } from '@/store/slices/uiSlice';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';

export interface ImageUploadFieldProps {
  value: string;
  onChange: (url: string) => void;
  label?: React.ReactNode;
  helperText?: string;
  placeholder?: string;
  folderName?: string;
  previewAlt?: string;
  compact?: boolean;
  fallbackIcon?: React.ReactNode;
  disabled?: boolean;
  inputType?: 'url' | 'text';
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  value,
  onChange,
  label,
  helperText = 'Hỗ trợ PNG, JPG, WEBP, GIF — tối đa 10MB',
  placeholder = 'https://res.cloudinary.com/...',
  folderName,
  previewAlt = 'Preview',
  compact = false,
  fallbackIcon,
  disabled = false,
  inputType = 'url',
}) => {
  const dispatch = useAppDispatch();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingLink, setIsUploadingLink] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isDragActive, setIsDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isAnyBusy = isUploading || isUploadingLink;

  const handleUploadFromLink = async () => {
    const cleanUrl = value.trim();
    if (!cleanUrl || isAnyBusy || disabled) return;
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      setErrorMessage('Vui lòng nhập đường dẫn hình ảnh bắt đầu bằng http:// hoặc https://.');
      return;
    }

    setErrorMessage(null);
    setIsUploadingLink(true);
    try {
      const result = await apiUploadImageFromUrl(cleanUrl, { folderName });
      onChange(result.imageUrl);
      dispatch(
        showToast({
          message: 'Đã tải ảnh từ URL lên Cloudinary thành công!',
          type: 'success',
        })
      );
    } catch (err: unknown) {
      const msg = getUploadErrorMessage(
        err,
        'Không thể tải ảnh từ URL lên Cloudinary. Vui lòng thử lại.'
      );
      setErrorMessage(msg);
      dispatch(showToast({ message: msg, type: 'error' }));
    } finally {
      setIsUploadingLink(false);
    }
  };

  const handleUploadFile = async (file: File | undefined | null) => {
    if (!file || isUploading || disabled) return;
    setErrorMessage(null);
    setIsUploading(true);
    setProgress(10);

    try {
      const result = await apiUploadImage(file, {
        folderName,
        onProgress: (pct) => setProgress(Math.max(10, pct)),
      });
      onChange(result.imageUrl);
      dispatch(showToast({ message: 'Tải ảnh lên thành công!', type: 'success' }));
    } catch (err: unknown) {
      const msg = getUploadErrorMessage(err, 'Không thể tải ảnh lên. Vui lòng thử lại.');
      setErrorMessage(msg);
      dispatch(showToast({ message: msg, type: 'error' }));
    } finally {
      setIsUploading(false);
      setProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleUploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (disabled || isUploading) return;
    const file = e.dataTransfer.files?.[0];
    void handleUploadFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isUploading) {
      setIsDragActive(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const triggerFilePicker = () => {
    if (!disabled && !isUploading) {
      fileInputRef.current?.click();
    }
  };

  const trimmedValue = value.trim();
  const canUploadFromLink =
    (trimmedValue.startsWith('http://') || trimmedValue.startsWith('https://')) &&
    !trimmedValue.includes('res.cloudinary.com/');

  if (compact) {
    return (
      <div className="space-y-2">
        {label && (
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {label}
          </label>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          disabled={disabled || isUploading}
        />

        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`flex items-center gap-2.5 p-2 rounded-xl border transition-colors ${
            isDragActive
              ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30 border-dashed'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
            {trimmedValue ? (
              <img
                src={trimmedValue}
                alt={previewAlt}
                className="w-full h-full object-cover"
              />
            ) : (
              fallbackIcon ?? <Icons.ImageIcon size={18} className="text-slate-400" />
            )}
          </div>

          <input
            type={inputType}
            value={value}
            disabled={disabled || isUploading}
            onChange={(e) => {
              setErrorMessage(null);
              onChange(e.target.value);
            }}
            placeholder={placeholder}
            className="flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500 disabled:opacity-60"
          />

          <Button
            type="button"
            size="sm"
            variant="secondary"
            isLoading={isUploading}
            disabled={disabled || isAnyBusy}
            onClick={triggerFilePicker}
            leftIcon={<Icons.Upload size={14} />}
            className="shrink-0"
          >
            {isUploading ? `${progress}%` : 'Tải ảnh'}
          </Button>

          {canUploadFromLink && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isUploadingLink}
              disabled={disabled || isAnyBusy}
              onClick={() => void handleUploadFromLink()}
              leftIcon={<Icons.Cloud size={14} />}
              className="shrink-0"
              title="Đưa ảnh từ URL này lên Cloudinary (/v1/api/upload/image/cloundary)"
            >
              {isUploadingLink ? 'Đang tải...' : 'Lưu Cloud'}
            </Button>
          )}

          {trimmedValue && !isUploading && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange('')}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              title="Xóa ảnh"
            >
              <Icons.X size={14} />
            </button>
          )}
        </div>

        {isUploading && (
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-150 rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-[11px]">
            <span className="flex items-center gap-1.5">
              <Icons.AlertCircle size={13} className="shrink-0" />
              {errorMessage}
            </span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded cursor-pointer"
            >
              <Icons.X size={12} />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {label && (
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
          {label}
        </label>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled || isUploading}
      />

      {/* Drag & Drop Upload Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={triggerFilePicker}
        role="button"
        tabIndex={disabled || isUploading ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerFilePicker();
          }
        }}
        className={`relative flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl border-2 border-dashed transition-all cursor-pointer select-none ${
          isDragActive
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
            : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-800/40'
        } ${disabled || isUploading ? 'opacity-70 cursor-not-allowed' : ''}`}
      >
        <div className="w-20 h-20 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
          {trimmedValue ? (
            <img
              src={trimmedValue}
              alt={previewAlt}
              className="w-full h-full object-cover"
            />
          ) : (
            fallbackIcon ?? <Icons.ImageIcon size={26} className="text-slate-400" />
          )}
        </div>

        <div className="flex-1 text-center sm:text-left space-y-1 min-w-0">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {isUploading
                ? `Đang tải ảnh lên... (${progress}%)`
                : isDragActive
                  ? 'Thả tệp hình ảnh vào đây'
                  : trimmedValue
                    ? 'Nhấn hoặc kéo thả để thay đổi hình ảnh'
                    : 'Nhấn để chọn ảnh hoặc kéo thả vào đây'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {helperText}
          </p>

          {isUploading && (
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden mt-2">
              <div
                className="h-full bg-indigo-600 transition-all duration-150 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>

        <div
          className="flex items-center gap-1.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            size="sm"
            variant="primary"
            isLoading={isUploading}
            disabled={disabled || isUploading}
            onClick={triggerFilePicker}
            leftIcon={<Icons.Upload size={14} />}
          >
            {isUploading ? 'Đang tải...' : 'Chọn tệp'}
          </Button>
          {trimmedValue && !isUploading && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => onChange('')}
              title="Xóa ảnh đại diện"
            >
              <Icons.Trash2 size={14} className="text-rose-500" />
            </Button>
          )}
        </div>
      </div>

      {/* Fallback direct URL input + upload link to Cloudinary (/v1/api/upload/image/cloundary) */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <span className="text-[11px] font-medium text-slate-400 shrink-0">
          Hoặc dán URL:
        </span>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <input
            type={inputType}
            value={value}
            disabled={disabled || isAnyBusy}
            onChange={(e) => {
              setErrorMessage(null);
              onChange(e.target.value);
            }}
            placeholder={placeholder}
            className="flex-1 min-w-0 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500 disabled:opacity-60"
          />
          {canUploadFromLink && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={isUploadingLink}
              disabled={disabled || isAnyBusy}
              onClick={() => void handleUploadFromLink()}
              leftIcon={<Icons.Cloud size={14} />}
              className="shrink-0"
              title="Tải ảnh từ URL lên Cloudinary (/v1/api/upload/image/cloundary)"
            >
              {isUploadingLink ? 'Đang tải...' : 'Upload Cloudinary'}
            </Button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs">
          <span className="flex items-center gap-2">
            <Icons.AlertCircle size={15} className="shrink-0" />
            {errorMessage}
          </span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="p-1 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-lg cursor-pointer"
          >
            <Icons.X size={13} />
          </button>
        </div>
      )}
    </div>
  );
};

export interface CompactImageUploadButtonProps {
  onUploaded: (url: string) => void;
  onError?: (message: string) => void;
  folderName?: string;
  title?: string;
  disabled?: boolean;
}

export const CompactImageUploadButton: React.FC<CompactImageUploadButtonProps> = ({
  onUploaded,
  onError,
  folderName,
  title = 'Tải ảnh lên từ máy tính',
  disabled = false,
}) => {
  const dispatch = useAppDispatch();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || isUploading || disabled) return;

    setIsUploading(true);
    try {
      const result = await apiUploadImage(file, { folderName });
      onUploaded(result.imageUrl);
      dispatch(showToast({ message: 'Tải ảnh biến thể thành công!', type: 'success' }));
    } catch (err: unknown) {
      const msg = getUploadErrorMessage(err, 'Không thể tải ảnh lên.');
      onError?.(msg);
      dispatch(showToast({ message: msg, type: 'error' }));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleChange}
        className="hidden"
        disabled={disabled || isUploading}
      />
      <button
        type="button"
        disabled={disabled || isUploading}
        onClick={() => fileInputRef.current?.click()}
        title={title}
        aria-label={title}
        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isUploading ? (
          <span className="block w-3.5 h-3.5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        ) : (
          <Icons.Upload size={13} />
        )}
      </button>
    </>
  );
};
