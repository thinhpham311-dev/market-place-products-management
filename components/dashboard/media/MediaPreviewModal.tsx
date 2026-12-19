'use client';

import React from 'react';
import {
  CloudinaryImageAsset,
  formatFileBytes,
} from '@/services/CloudinaryService';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { Modal } from '@/components/ui/Modal';
import { formatMediaDateLabel } from './mediaTypes';

interface MediaPreviewModalProps {
  asset: CloudinaryImageAsset | null;
  copiedId: string | null;
  isDeleting?: boolean;
  onClose: () => void;
  onCopyUrl: (asset: CloudinaryImageAsset) => void;
  onDelete: (asset: CloudinaryImageAsset) => void;
}

export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({
  asset,
  copiedId,
  isDeleting = false,
  onClose,
  onCopyUrl,
  onDelete,
}) => {
  return (
    <Modal
      isOpen={Boolean(asset)}
      onClose={onClose}
      title={asset?.fileName || 'Chi tiết hình ảnh'}
      description={asset?.publicId}
      maxWidth="3xl"
      footer={
        asset && (
          <>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={isDeleting}
              disabled={isDeleting}
              onClick={() => onDelete(asset)}
              leftIcon={<Icons.Trash2 size={14} />}
              className="mr-auto"
            >
              Xóa ảnh
            </Button>
            <a
              href={asset.secureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Icons.ExternalLink size={14} />
              Mở tab mới
            </a>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onCopyUrl(asset)}
              leftIcon={
                copiedId === asset.publicId ? (
                  <Icons.Check size={14} />
                ) : (
                  <Icons.Copy size={14} />
                )
              }
            >
              {copiedId === asset.publicId ? 'Đã sao chép URL' : 'Sao chép URL'}
            </Button>
          </>
        )
      }
    >
      {asset && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-center max-h-[420px] overflow-hidden">
            <img
              src={asset.secureUrl}
              alt={asset.fileName}
              className="max-h-[380px] max-w-full object-contain rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] text-slate-400">Thư mục</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                {asset.folder || '/ (root)'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] text-slate-400">Định dạng</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 uppercase">
                {asset.format}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] text-slate-400">Kích thước</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                {asset.width && asset.height ? `${asset.width} × ${asset.height} px` : '—'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] text-slate-400">Dung lượng</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatFileBytes(asset.bytes)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Nguồn API:</span>
            {asset.sources.map((src) => (
              <span
                key={src}
                className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-mono text-[11px]"
              >
                /v1/api/upload/{src}
              </span>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Secure URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={asset.secureUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-800 dark:text-slate-200 outline-none"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onCopyUrl(asset)}
                leftIcon={<Icons.Copy size={13} />}
              >
                Copy
              </Button>
            </div>
          </div>

          {asset.createdAt && (
            <p className="text-[11px] text-slate-400">
              Tải lên lúc: {formatMediaDateLabel(asset.createdAt)}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
};
