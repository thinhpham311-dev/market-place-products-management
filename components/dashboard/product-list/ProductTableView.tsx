'use client';

import React, { useState } from 'react';
import { Product } from '@/types/product';
import { ProductTableMobileList } from './ProductTableMobileList';
import { ProductTableDesktop } from './ProductTableDesktop';

interface ProductTableViewProps {
  products: Product[];
  selectedIds: string[];
  isAllSelected: boolean;
  publishingIds?: Record<string, boolean>;
  unpublishingIds?: Record<string, boolean>;
  onSelectAll: (checked: boolean) => void;
  onToggleSelect: (id: string) => void;
  onSelectProduct: (product: Product) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onDuplicateProduct: (product: Product) => void;
  onToggleStatus: (id: string) => void;
  onOpenPublishModal: (product: Product) => void;
  onUnpublishProduct?: (product: Product) => void;
  onQuickUpdateStock: (id: string, newStock: number) => void;
  onReorder?: (sourceId: string, targetId: string) => void;
}

export const ProductTableView: React.FC<ProductTableViewProps> = ({
  products,
  selectedIds,
  isAllSelected,
  publishingIds = {},
  unpublishingIds = {},
  onSelectAll,
  onToggleSelect,
  onSelectProduct,
  onEditProduct,
  onDeleteProduct,
  onDuplicateProduct,
  onToggleStatus,
  onOpenPublishModal,
  onUnpublishProduct,
  onQuickUpdateStock,
  onReorder,
}) => {
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [inlineStockVal, setInlineStockVal] = useState<number>(0);

  const handleStartEditStock = (id: string, currentStock: number) => {
    setEditingStockId(id);
    setInlineStockVal(currentStock);
  };

  const handleSaveStock = (id: string) => {
    onQuickUpdateStock(id, Math.max(0, inlineStockVal));
    setEditingStockId(null);
  };

  const isIndeterminate =
    products.some((p) => selectedIds.includes(p.id)) && !isAllSelected;

  const sharedProps = {
    products,
    selectedIds,
    isAllSelected,
    isIndeterminate,
    publishingIds,
    unpublishingIds,
    editingStockId,
    inlineStockVal,
    onStartEditStock: handleStartEditStock,
    onChangeInlineStock: setInlineStockVal,
    onSaveStock: handleSaveStock,
    onCancelEditStock: () => setEditingStockId(null),
    onSelectAll,
    onToggleSelect,
    onSelectProduct,
    onEditProduct,
    onDeleteProduct,
    onDuplicateProduct,
    onToggleStatus,
    onOpenPublishModal,
    onUnpublishProduct,
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
      <ProductTableMobileList {...sharedProps} />
      <ProductTableDesktop {...sharedProps} onReorder={onReorder} />
    </div>
  );
};
