'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import {
  apiUploadImageFromUrl,
  apiUploadImages,
  getUploadErrorMessage,
} from '@/services/UploadService';
import { useAppDispatch } from '@/store/hooks';
import { showToast } from '@/store/slices/uiSlice';

interface MediaTabProps {
  thumbnail: string;
  setThumbnail: (v: string) => void;
  images: string[];
  setImages: (v: string[]) => void;
}

function isPlaceholderImage(url: string): boolean {
  const trimmed = url.trim();
  return (
    !trimmed ||
    trimmed === 'product_thumb' ||
    trimmed.includes('Image-not-found') ||
    trimmed.includes('undefined')
  );
}

export const MediaTab: React.FC<MediaTabProps> = ({
  thumbnail,
  setThumbnail,
  images,
  setImages,
}) => {
  const dispatch = useAppDispatch();
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(null);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [isUploadingUrl, setIsUploadingUrl] = useState(false);
  const [galleryProgress, setGalleryProgress] = useState<{ completed: number; total: number } | null>(null);
  const [isGalleryDragActive, setIsGalleryDragActive] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  const handleThumbnailChange = (nextUrl: string) => {
    const clean = nextUrl.trim();
    setThumbnail(nextUrl);
    if (clean && !isPlaceholderImage(clean)) {
      const cleanedExisting = images.filter((img) => !isPlaceholderImage(img));
      if (!cleanedExisting.includes(clean)) {
        setImages([clean, ...cleanedExisting]);
      }
    }
  };

  const handleAddImage = () => {
    const trimmed = newImageUrl.trim();
    if (trimmed) {
      const cleanedExisting = images.filter((img) => !isPlaceholderImage(img));
      const nextImages = cleanedExisting.includes(trimmed)
        ? cleanedExisting
        : [...cleanedExisting, trimmed];
      setImages(nextImages);
      if (isPlaceholderImage(thumbnail)) {
        setThumbnail(trimmed);
      }
      setNewImageUrl('');
    }
  };

  const handleUploadGalleryUrlToCloudinary = async () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed || isUploadingUrl || isUploadingGallery) return;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      setGalleryError('Vui lòng nhập URL hình ảnh bắt đầu bằng http:// hoặc https://.');
      return;
    }

    setGalleryError(null);
    setIsUploadingUrl(true);
    try {
      const result = await apiUploadImageFromUrl(trimmed, { folderName: 'products' });
      const cleanedExisting = images.filter((img) => !isPlaceholderImage(img));
      const nextImages = cleanedExisting.includes(result.imageUrl)
        ? cleanedExisting
        : [...cleanedExisting, result.imageUrl];
      setImages(nextImages);
      if (isPlaceholderImage(thumbnail)) {
        setThumbnail(result.imageUrl);
      }
      setNewImageUrl('');
      dispatch(
        showToast({
          message: 'Đã tải ảnh từ URL lên Cloudinary và thêm vào bộ sưu tập!',
          type: 'success',
        })
      );
    } catch (err: unknown) {
      const msg = getUploadErrorMessage(
        err,
        'Không thể tải ảnh từ URL lên Cloudinary.'
      );
      setGalleryError(msg);
      dispatch(showToast({ message: msg, type: 'error' }));
    } finally {
      setIsUploadingUrl(false);
    }
  };

  const handleConfirmDeleteImage = () => {
    if (pendingDeleteIndex === null) return;
    const removedUrl = images[pendingDeleteIndex];
    const remaining = images.filter((_, i) => i !== pendingDeleteIndex);
    setImages(remaining);
    if (removedUrl && thumbnail.trim() === removedUrl.trim()) {
      setThumbnail(remaining[0] || '');
    }
    setPendingDeleteIndex(null);
  };

  const handleUploadGalleryFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || isUploadingGallery) return;
    const files = Array.from(fileList).filter((f) => f && f.size > 0);
    if (files.length === 0) return;

    setGalleryError(null);
    setIsUploadingGallery(true);
    setGalleryProgress({ completed: 0, total: files.length });

    try {
      const { uploaded, errors } = await apiUploadImages(files, {
        folderName: 'products',
        onProgress: (completed, total) => setGalleryProgress({ completed, total }),
      });

      if (uploaded.length > 0) {
        const newUrls = uploaded.map((item) => item.imageUrl);
        const cleanedExisting = images.filter((img) => !isPlaceholderImage(img));
        const mergedImages = Array.from(new Set([...cleanedExisting, ...newUrls]));
        setImages(mergedImages);
        if (isPlaceholderImage(thumbnail)) {
          setThumbnail(newUrls[0]);
        }
        dispatch(
          showToast({
            message: `Đã tải lên thành công ${uploaded.length}/${files.length} ảnh Cloudinary và gắn vào sản phẩm!`,
            type: errors.length > 0 ? 'warning' : 'success',
          })
        );
      }

      if (errors.length > 0) {
        const firstErr = `${errors[0].fileName}: ${errors[0].message}`;
        const summary =
          errors.length > 1
            ? `${firstErr} (và ${errors.length - 1} tệp khác bị lỗi)`
            : firstErr;
        setGalleryError(summary);
        if (uploaded.length === 0) {
          dispatch(showToast({ message: summary, type: 'error' }));
        }
      }
    } finally {
      setIsUploadingGallery(false);
      setGalleryProgress(null);
      if (galleryInputRef.current) {
        galleryInputRef.current.value = '';
      }
    }
  };

  const handleGalleryFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    void handleUploadGalleryFiles(e.target.files);
  };

  const handleGalleryDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDragActive(false);
    if (isUploadingGallery) return;
    void handleUploadGalleryFiles(e.dataTransfer.files);
  };

  const handleGalleryDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isUploadingGallery) {
      setIsGalleryDragActive(true);
    }
  };

  const handleGalleryDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDragActive(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Cover Thumbnail Upload + URL */}
      <ImageUploadField
        label="Ảnh đại diện chính (Cover Thumbnail → product_thumb)"
        value={thumbnail}
        onChange={handleThumbnailChange}
        folderName="products"
        previewAlt="Ảnh bìa sản phẩm"
        placeholder="https://res.cloudinary.com/..."
        helperText="Tỷ lệ khuyến nghị 1:1 — ảnh tải lên Cloudinary sẽ tự động lưu vào product_thumb khi gọi /v1/api/product/spu/create"
      />

      {/* Bound Cloudinary URL status for SPU create */}
      {!isPlaceholderImage(thumbnail) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-[11px] text-emerald-800 dark:text-emerald-300">
          <div className="flex items-center gap-2 min-w-0">
            <Icons.CheckCircle2 size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="truncate">
              URL Cloudinary đã gắn vào{' '}
              <code className="font-mono font-bold">product_thumb</code>:{' '}
              <code className="font-mono">{thumbnail}</code>
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 font-mono font-semibold shrink-0">
            {images.filter((img) => !isPlaceholderImage(img)).length} ảnh sẽ lưu vào SPU
          </span>
        </div>
      )}

      {/* Gallery Images */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Bộ sưu tập ảnh phụ (Gallery — {images.length} ảnh)
            </label>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Chọn hoặc kéo thả nhiều tệp ảnh cùng lúc để tải lên máy chủ
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="primary"
            isLoading={isUploadingGallery}
            disabled={isUploadingGallery}
            onClick={() => galleryInputRef.current?.click()}
            leftIcon={<Icons.Upload size={14} />}
          >
            {isUploadingGallery && galleryProgress
              ? `Đang tải (${galleryProgress.completed}/${galleryProgress.total})...`
              : 'Tải lên nhiều ảnh'}
          </Button>
        </div>

        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleGalleryFileChange}
          className="hidden"
          disabled={isUploadingGallery}
        />

        {/* Multi-file Dropzone */}
        <div
          onDrop={handleGalleryDrop}
          onDragOver={handleGalleryDragOver}
          onDragLeave={handleGalleryDragLeave}
          onClick={() => !isUploadingGallery && galleryInputRef.current?.click()}
          role="button"
          tabIndex={isUploadingGallery ? -1 : 0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isUploadingGallery) {
              e.preventDefault();
              galleryInputRef.current?.click();
            }
          }}
          className={`flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed transition-all cursor-pointer select-none ${
            isGalleryDragActive
              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
              : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/60 dark:bg-slate-800/40'
          } ${isUploadingGallery ? 'opacity-70 cursor-not-allowed' : ''}`}
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            {isUploadingGallery ? (
              <span className="w-5 h-5 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin" />
            ) : (
              <Icons.Upload size={20} />
            )}
          </div>
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {isUploadingGallery && galleryProgress
              ? `Đang tải lên ảnh ${galleryProgress.completed}/${galleryProgress.total}...`
              : isGalleryDragActive
                ? 'Thả các tệp hình ảnh vào đây'
                : 'Kéo thả ảnh vào đây hoặc nhấn để chọn từ máy tính'}
          </p>
          <p className="text-[11px] text-slate-400">
            Hỗ trợ chọn nhiều ảnh (PNG, JPG, WEBP, GIF — tối đa 10MB/tệp)
          </p>

          {isUploadingGallery && galleryProgress && (
            <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden mt-1">
              <div
                className="h-full bg-indigo-600 transition-all duration-150 rounded-full"
                style={{
                  width: `${Math.max(
                    12,
                    Math.round((galleryProgress.completed / galleryProgress.total) * 100)
                  )}%`,
                }}
              />
            </div>
          )}
        </div>

        {galleryError && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs">
            <span className="flex items-center gap-2">
              <Icons.AlertCircle size={15} className="shrink-0" />
              {galleryError}
            </span>
            <button
              type="button"
              onClick={() => setGalleryError(null)}
              className="p-1 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-lg cursor-pointer"
            >
              <Icons.X size={13} />
            </button>
          </div>
        )}

        {/* Paste URL fallback + Upload URL to Cloudinary (/v1/api/upload/image/cloundary) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="url"
            value={newImageUrl}
            disabled={isUploadingUrl || isUploadingGallery}
            onChange={(e) => setNewImageUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddImage();
              }
            }}
            placeholder="Hoặc dán URL hình ảnh phụ rồi nhấn Upload Cloudinary / Thêm ảnh..."
            className="flex-1 min-w-[200px] text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500 disabled:opacity-60"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={isUploadingUrl}
            disabled={isUploadingUrl || isUploadingGallery || !newImageUrl.trim()}
            onClick={() => void handleUploadGalleryUrlToCloudinary()}
            leftIcon={<Icons.Cloud size={14} />}
            title="Tải ảnh từ URL lên Cloudinary qua /v1/api/upload/image/cloundary"
          >
            {isUploadingUrl ? 'Đang tải...' : 'Upload Cloudinary'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isUploadingUrl || isUploadingGallery}
            onClick={handleAddImage}
            leftIcon={<Icons.Plus size={14} />}
          >
            Thêm ảnh
          </Button>
        </div>

        {/* Gallery Grid */}
        {images.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {images.map((img, idx) => {
              const isCover = thumbnail.trim() === img.trim();
              return (
                <div
                  key={`${img}-${idx}`}
                  className={`relative aspect-square rounded-xl overflow-hidden border group bg-slate-100 dark:bg-slate-800 ${
                    isCover
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <img
                    src={img}
                    alt={`Gallery ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />

                  {isCover && (
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-indigo-600/90 text-white text-[10px] font-bold shadow-xs">
                      Ảnh bìa
                    </span>
                  )}

                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {!isCover && (
                      <button
                        type="button"
                        onClick={() => setThumbnail(img)}
                        className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-indigo-600 text-white cursor-pointer shadow-sm"
                        title="Đặt làm ảnh đại diện chính"
                      >
                        <Icons.Check size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteIndex(idx)}
                      className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-sm"
                      title="Xóa hình ảnh"
                    >
                      <Icons.Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={pendingDeleteIndex !== null}
        title="Xóa hình ảnh khỏi bộ sưu tập"
        message="Bạn có chắc chắn muốn gỡ bỏ hình ảnh này khỏi bộ sưu tập ảnh phụ của sản phẩm?"
        itemName={pendingDeleteIndex !== null ? `Hình ảnh #${pendingDeleteIndex + 1}` : ''}
        itemSubtitle={pendingDeleteIndex !== null ? images[pendingDeleteIndex] : ''}
        itemImage={pendingDeleteIndex !== null ? images[pendingDeleteIndex] : undefined}
        onClose={() => setPendingDeleteIndex(null)}
        onConfirm={handleConfirmDeleteImage}
      />
    </div>
  );
};
