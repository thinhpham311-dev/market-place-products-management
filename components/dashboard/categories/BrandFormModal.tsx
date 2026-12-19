'use client';

import React from 'react';
import { slugify } from '@/lib/utils/extract';
import { Icons } from '@/components/ui/Icons';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ImageUploadField } from '@/components/ui/ImageUploadField';

export interface BrandFormData {
  name: string;
  slug: string;
  description: string;
  logo: string;
  brand_active: boolean;
}

interface BrandFormModalProps {
  isOpen: boolean;
  isEditing: boolean;
  formData: BrandFormData;
  onChange: React.Dispatch<React.SetStateAction<BrandFormData>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const BrandFormModal: React.FC<BrandFormModalProps> = ({
  isOpen,
  isEditing,
  formData,
  onChange,
  onClose,
  onSubmit,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Chỉnh sửa thương hiệu' : 'Thêm thương hiệu mới'}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
            Tên thương hiệu <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            value={formData.name}
            onChange={(e) => {
              const name = e.target.value;
              onChange((prev) => ({
                ...prev,
                name,
                slug: !isEditing && !prev.slug ? slugify(name) : prev.slug,
              }));
            }}
            placeholder="VD: Nike, NovaWear, Adidas..."
            className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Đường dẫn Slug (Tùy chọn)
          </label>
          <input
            type="text"
            value={formData.slug}
            onChange={(e) => onChange((prev) => ({ ...prev, slug: e.target.value }))}
            placeholder="VD: novawear, nike..."
            className="w-full text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
          />
        </div>

        <ImageUploadField
          compact
          label="Logo / Hình ảnh thương hiệu"
          value={formData.logo}
          onChange={(url) => onChange((prev) => ({ ...prev, logo: url }))}
          folderName="brands"
          previewAlt={formData.name || 'Brand logo'}
          placeholder="https://example.com/logo.png"
          fallbackIcon={<Icons.Tag size={18} className="text-slate-400" />}
        />

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Mô tả ngắn thương hiệu
          </label>
          <textarea
            rows={3}
            value={formData.description}
            onChange={(e) => onChange((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Giới thiệu về xuất xứ, định vị thương hiệu..."
            className="w-full text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Trạng thái hoạt động (Active)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hiển thị thương hiệu này trong các bộ lọc và danh sách tạo sản phẩm.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={formData.brand_active}
            onClick={() =>
              onChange((prev) => ({ ...prev, brand_active: !prev.brand_active }))
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              formData.brand_active ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out ${
                formData.brand_active ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </Button>
          <Button type="submit" variant="primary" size="sm">
            {isEditing ? 'Lưu thay đổi' : 'Tạo thương hiệu'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
