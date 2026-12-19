'use client';

import React from 'react';
import { ProductBrand } from '@/types/product';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { Icons } from '@/components/ui/Icons';

interface BrandCardProps {
  brand: ProductBrand;
  index: number;
  productCount: number;
  isDragging: boolean;
  isDragOver: boolean;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDragLeave: (id: string) => void;
  onDrop: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
  onToggleStatus: (brand: ProductBrand) => void;
  onEdit: (brand: ProductBrand) => void;
  onDelete: (brand: ProductBrand) => void;
}

export const BrandCard: React.FC<BrandCardProps> = ({
  brand: b,
  index,
  productCount,
  isDragging,
  isDragOver,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onToggleStatus,
  onEdit,
  onDelete,
}) => {
  const { t } = useTranslation();
  const isActive = b.brand_active !== false;

  return (
    <div
      onDragOver={(e) => onDragOver(e, b.id)}
      onDragLeave={() => onDragLeave(b.id)}
      onDrop={(e) => onDrop(e, b.id)}
      className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all p-4 flex flex-col justify-between shadow-xs ${
        isDragging
          ? 'opacity-30 border-dashed border-indigo-400 bg-indigo-50/20'
          : isDragOver
            ? 'border-indigo-600 ring-2 ring-indigo-500/40 scale-[1.02] bg-indigo-50/40 dark:bg-indigo-950/30'
            : isActive
              ? 'border-slate-200/80 dark:border-slate-800 hover:border-indigo-400/60 dark:hover:border-indigo-600/60'
              : 'border-amber-200/70 dark:border-amber-900/40 bg-amber-50/20 dark:bg-amber-950/10'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              draggable
              onDragStart={(e) => onDragStart(e, b.id)}
              onDragEnd={onDragEnd}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-grab active:cursor-grabbing select-none shrink-0"
              title="Kéo thả để sắp xếp độ ưu tiên thương hiệu"
            >
              <Icons.GripVertical size={13} className="shrink-0" />
              <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                #{b.priority ?? index + 1}
              </span>
            </div>

            {b.logo ? (
              <img
                src={b.logo}
                alt={b.name}
                className="w-10 h-10 rounded-xl object-contain bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-1 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-violet-600 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/20">
                {b.name.slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {b.name}
                </h4>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                    isActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5">
                /{b.slug}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => onToggleStatus(b)}
              title={isActive ? 'Nhấn để chuyển sang Inactive' : 'Nhấn để chuyển sang Active'}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                  isActive ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => onEdit(b)}
              className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              title="Chỉnh sửa thương hiệu"
            >
              <Icons.Edit2 size={14} />
            </button>

            <button
              type="button"
              onClick={() => onDelete(b)}
              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
              title="Xóa thương hiệu"
            >
              <Icons.Trash2 size={14} />
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 line-clamp-2 leading-relaxed">
          {b.description || 'Chưa có mô tả cho thương hiệu này.'}
        </p>
      </div>

      <div className="mt-3.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          {productCount} {t('table.products_unit')}
        </span>
        <span className="text-[11px] font-mono text-slate-400">ID: {b.id}</span>
      </div>
    </div>
  );
};
