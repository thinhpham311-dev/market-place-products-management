'use client';

import React from 'react';
import { Product, ProductCategory } from '@/types/product';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { BasicInfoTab } from './product-form/BasicInfoTab';
import { MediaTab } from './product-form/MediaTab';
import { PricingTab } from './product-form/PricingTab';
import { VariantsTab } from './product-form/VariantsTab';
import { InventoryTab } from './product-form/InventoryTab';
import { SeoChannelsTab } from './product-form/SeoChannelsTab';
import { FormTab, useProductForm } from './product-form/useProductForm';

export type { FormTab };

interface ProductFormViewProps {
  onCancel: () => void;
  onSave: (product: Partial<Product>) => void | Promise<void>;
  initialData?: Product | null;
  categories: ProductCategory[];
  isSubmitting?: boolean;
}

const FORM_TABS = [
  { id: 'basic' as const, label: 'Thông tin chung', icon: Icons.Package },
  { id: 'media' as const, label: 'Hình ảnh & Media', icon: Icons.ImageIcon },
  { id: 'pricing' as const, label: 'Giá & Lợi nhuận', icon: Icons.DollarSign },
  { id: 'variants' as const, label: 'Biến thể sản phẩm', icon: Icons.Layers },
  { id: 'inventory' as const, label: 'Kho & Định mức', icon: Icons.Boxes },
  { id: 'seo' as const, label: 'Kênh bán & SEO', icon: Icons.Globe },
];

export const ProductFormView: React.FC<ProductFormViewProps> = (props) => {
  return <ProductFormInner key={props.initialData?.id ?? 'new'} {...props} />;
};

const ProductFormInner: React.FC<ProductFormViewProps> = ({
  onCancel,
  onSave,
  initialData,
  categories,
  isSubmitting = false,
}) => {
  const form = useProductForm({ initialData, categories, onSave, isSubmitting });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void form.handleProcessSave();
  };

  const handleSubmitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    void form.handleProcessSave('draft');
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="sticky top-16 z-20 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md py-3 -mx-2 px-2 border-b border-slate-200/70 dark:border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="mt-0.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Quay lại"
          >
            <Icons.ChevronLeft size={18} />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {initialData ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới (Create SPU)'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {initialData ? (
                <>
                  Cập nhật thông tin SPU &amp; SKU gửi tới{' '}
                  <code className="font-mono text-indigo-600 dark:text-indigo-400">
                    /v1/api/product/spu/update/{initialData.product_id || initialData.id}
                  </code>
                </>
              ) : (
                <>
                  Điền thông tin SPU &amp; SKU chuẩn để gửi tới{' '}
                  <code className="font-mono text-indigo-600 dark:text-indigo-400">
                    /v1/api/product/spu/create
                  </code>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!initialData && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={form.applyExampleSpuData}
              disabled={form.isBusy}
              leftIcon={<Icons.RefreshCw size={14} />}
            >
              Nạp JSON mẫu
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onCancel} disabled={form.isBusy}>
            Hủy bỏ
          </Button>
          {!initialData && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSubmitDraft}
              disabled={form.isBusy}
              isLoading={form.isBusy && form.status === 'draft'}
            >
              Lưu bản nháp
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => void form.handleProcessSave(initialData ? form.status : 'active')}
            disabled={form.isBusy}
            isLoading={form.isBusy}
            leftIcon={<Icons.Rocket size={15} />}
            className="bg-emerald-600 hover:bg-emerald-700 shadow-none border-transparent"
          >
            {initialData ? 'Lưu thay đổi' : 'Lưu & Xuất bản ngay'}
          </Button>
        </div>
      </div>

      {form.formError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center gap-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          <Icons.AlertCircle size={16} className="shrink-0 text-rose-500" />
          <span>{form.formError}</span>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6">
        <div className="sticky top-[8.25rem] z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pt-1 flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3 mb-6 overflow-x-auto custom-scrollbar">
          {FORM_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = form.activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => form.setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {form.activeTab === 'basic' && (
            <BasicInfoTab
              name={form.name}
              setName={form.setName}
              sku={form.sku}
              setSku={form.setSku}
              barcode={form.barcode}
              setBarcode={form.setBarcode}
              categoryId={form.effectiveCategoryId}
              setCategoryId={form.setCategoryId}
              categories={form.activeCategories}
              brand={form.brand}
              setBrand={form.setBrand}
              shortDescription={form.shortDescription}
              setShortDescription={form.setShortDescription}
              description={form.description}
              setDescription={form.setDescription}
              tags={form.tags}
              setTags={form.setTags}
              productCategoryList={form.productCategoryList}
              setProductCategoryList={form.setProductCategoryList}
              productAttributes={form.productAttributes}
              setProductAttributes={form.setProductAttributes}
              isEdit={Boolean(initialData)}
            />
          )}

          {form.activeTab === 'media' && (
            <MediaTab
              thumbnail={form.thumbnail}
              setThumbnail={form.setThumbnail}
              images={form.images}
              setImages={form.setImages}
            />
          )}

          {form.activeTab === 'pricing' && (
            <PricingTab
              price={form.price}
              setPrice={form.setPrice}
              originalPrice={form.originalPrice}
              setOriginalPrice={form.setOriginalPrice}
              costPrice={form.costPrice}
              setCostPrice={form.setCostPrice}
            />
          )}

          {form.activeTab === 'variants' && (
            <VariantsTab
              hasVariants={form.hasVariants}
              setHasVariants={form.setHasVariants}
              variantsList={form.variantsList}
              setVariantsList={form.setVariantsList}
              productVariations={form.productVariations}
              setProductVariations={form.setProductVariations}
              skuList={form.skuList}
              setSkuList={form.setSkuList}
              sku={form.sku}
              price={form.price}
              costPrice={form.costPrice}
              stock={form.stock}
            />
          )}

          {form.activeTab === 'inventory' && (
            <InventoryTab
              stock={form.stock}
              setStock={form.setStock}
              lowStockThreshold={form.lowStockThreshold}
              setLowStockThreshold={form.setLowStockThreshold}
              warehouseLocation={form.warehouseLocation}
              setWarehouseLocation={form.setWarehouseLocation}
              status={form.status}
              setStatus={form.setStatus}
            />
          )}

          {form.activeTab === 'seo' && (
            <SeoChannelsTab
              channels={form.channels}
              setChannels={form.setChannels}
              seoTitle={form.seoTitle}
              setSeoTitle={form.setSeoTitle}
              seoDescription={form.seoDescription}
              setSeoDescription={form.setSeoDescription}
              name={form.name}
              sku={form.sku}
              shortDescription={form.shortDescription}
            />
          )}
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => form.setShowJsonPreview((prev) => !prev)}
            className="flex items-center justify-between w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 font-mono">
              <Icons.Layers size={14} className="text-indigo-500" />
              {initialData
                ? `PATCH /v1/api/product/spu/update/${initialData.product_id || initialData.id} — Xem trước Request Body JSON (${form.skuList.length} SKUs)`
                : `POST /v1/api/product/spu/create — Xem trước Request Body JSON (${form.skuList.length} SKUs)`}
            </span>
            <Icons.ChevronDown
              size={15}
              className={`text-slate-400 transition-transform duration-200 ${
                form.showJsonPreview ? 'rotate-180' : ''
              }`}
            />
          </button>

          {form.showJsonPreview && (
            <pre className="mt-2.5 p-4 rounded-xl bg-slate-900 text-emerald-400 text-[11px] font-mono overflow-x-auto max-h-96 custom-scrollbar border border-slate-800">
              {JSON.stringify(form.liveSpuPayload, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
