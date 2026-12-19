'use client';

import React, { useRef } from 'react';
import { formatFileBytes } from '@/services/CloudinaryService';
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal';
import { useCloudinaryMedia } from './useCloudinaryMedia';
import { MediaHeader } from './MediaHeader';
import { MediaFolderSidebar } from './MediaFolderSidebar';
import { MediaAssetViews } from './MediaAssetViews';
import { MediaPreviewModal } from './MediaPreviewModal';

export const CloudinaryMediaManager: React.FC = () => {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const media = useCloudinaryMedia();

  const handleUploadWithReset = async (files: FileList | File[] | null) => {
    try {
      await media.handleUploadFiles(files);
    } finally {
      if (uploadInputRef.current) {
        uploadInputRef.current.value = '';
      }
    }
  };

  const triggerUploadDialog = () => {
    uploadInputRef.current?.click();
  };

  const pendingTargets = media.pendingDeleteAssets;
  const singleTarget = pendingTargets.length === 1 ? pendingTargets[0] : null;
  const totalPendingBytes = pendingTargets.reduce((sum, item) => sum + (item.bytes || 0), 0);

  return (
    <div
      className="space-y-5 animate-fade-in"
      onDragOver={(e) => {
        e.preventDefault();
        if (!media.isUploading) media.setIsDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) media.setIsDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        media.setIsDragActive(false);
        if (!media.isUploading && e.dataTransfer.files?.length) {
          void handleUploadWithReset(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleUploadWithReset(e.target.files)}
        className="hidden"
        disabled={media.isUploading}
      />

      <MediaHeader
        cloudName={media.cloudName}
        statuses={media.statuses}
        foldersCount={media.folders.length}
        totalCount={media.totalCount}
        visibleCount={media.visibleResources.length}
        totalLoadedBytes={media.totalLoadedBytes}
        selectedFolder={media.selectedFolder}
        directSubfoldersCount={media.directSubfolders.length}
        errorBanner={media.errorBanner}
        isLoading={media.isLoading}
        isUploading={media.isUploading}
        uploadProgress={media.uploadProgress}
        isDragActive={media.isDragActive}
        onRefresh={media.triggerRefresh}
        onTriggerUpload={triggerUploadDialog}
        onDismissError={() => media.setErrorBanner(null)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <MediaFolderSidebar
          foldersCount={media.folders.length}
          totalResourcesCount={media.resources.length}
          selectedFolder={media.selectedFolder}
          folderSearch={media.folderSearch}
          onFolderSearchChange={media.setFolderSearch}
          filteredFolders={media.filteredFolders}
          folderTree={media.folderTree}
          expandedFolders={media.expandedFolders}
          folderItemCounts={media.folderItemCounts}
          isLoading={media.isLoading}
          onSelectFolder={media.handleSelectFolder}
          onToggleExpand={media.toggleExpandFolder}
        />

        <MediaAssetViews
          selectedFolder={media.selectedFolder}
          breadcrumbs={media.breadcrumbs}
          sourceFilter={media.sourceFilter}
          onSourceFilterChange={media.setSourceFilter}
          sourceCounts={media.sourceCounts}
          searchInput={media.searchInput}
          onSearchInputChange={media.setSearchInput}
          formatFilter={media.formatFilter}
          onFormatFilterChange={media.setFormatFilter}
          availableFormats={media.availableFormats}
          sortMode={media.sortMode}
          onSortModeChange={media.setSortMode}
          viewMode={media.viewMode}
          onViewModeChange={media.setViewMode}
          directSubfolders={media.directSubfolders}
          folderItemCounts={media.folderItemCounts}
          visibleResources={media.visibleResources}
          isLoading={media.isLoading}
          isLoadingMore={media.isLoadingMore}
          hasMorePages={media.hasMorePages}
          copiedId={media.copiedId}
          selectedIds={media.selectedIds}
          deletingIds={media.deletingIds}
          onSelectFolder={media.handleSelectFolder}
          onPreviewAsset={media.setPreviewAsset}
          onCopyUrl={(asset) => void media.handleCopyUrl(asset)}
          onDeleteAsset={media.requestDeleteAsset}
          onToggleSelectAsset={media.toggleSelectAsset}
          onToggleSelectAllVisible={media.toggleSelectAllVisible}
          onClearSelection={media.clearSelection}
          onBulkDeleteSelected={media.requestBulkDeleteSelected}
          onTriggerUpload={triggerUploadDialog}
          onLoadMore={() => void media.handleLoadMore()}
        />
      </div>

      <MediaPreviewModal
        asset={media.previewAsset}
        copiedId={media.copiedId}
        isDeleting={Boolean(media.previewAsset && media.deletingIds[media.previewAsset.publicId])}
        onClose={() => media.setPreviewAsset(null)}
        onCopyUrl={(asset) => void media.handleCopyUrl(asset)}
        onDelete={media.requestDeleteAsset}
      />

      <ConfirmDeleteModal
        isOpen={pendingTargets.length > 0}
        isLoading={media.isDeletingConfirm}
        title={
          singleTarget
            ? 'Xác nhận xóa hình ảnh Cloudinary'
            : `Xác nhận xóa ${pendingTargets.length} hình ảnh Cloudinary`
        }
        subtitle="Tệp ảnh sẽ bị xóa vĩnh viễn khỏi Cloudinary và không thể khôi phục."
        message={
          singleTarget
            ? 'Bạn có chắc chắn muốn xóa tệp ảnh này khỏi Cloudinary? Các sản phẩm hoặc danh mục đang sử dụng URL này có thể bị lỗi hiển thị ảnh.'
            : `Bạn có chắc chắn muốn xóa ${pendingTargets.length} tệp ảnh đã chọn khỏi Cloudinary? Các trang đang dùng những URL này có thể bị mất hình ảnh.`
        }
        itemName={
          singleTarget ? singleTarget.fileName : `${pendingTargets.length} tệp hình ảnh đã chọn`
        }
        itemSubtitle={
          singleTarget
            ? singleTarget.publicId
            : pendingTargets
                .slice(0, 3)
                .map((item) => item.fileName)
                .join(', ') + (pendingTargets.length > 3 ? ` (+${pendingTargets.length - 3} tệp khác)` : '')
        }
        itemMeta={
          singleTarget
            ? `${singleTarget.format.toUpperCase()} • ${formatFileBytes(singleTarget.bytes)}${
                singleTarget.folder ? ` • /${singleTarget.folder}` : ''
              }`
            : `Tổng dung lượng: ${formatFileBytes(totalPendingBytes)}`
        }
        itemImage={singleTarget ? singleTarget.thumbUrl || singleTarget.secureUrl : undefined}
        confirmLabel={
          media.isDeletingConfirm
            ? 'Đang xóa...'
            : singleTarget
              ? 'Xóa hình ảnh'
              : `Xóa ${pendingTargets.length} ảnh`
        }
        onClose={media.cancelDelete}
        onConfirm={() => void media.confirmDeleteAssets()}
      />
    </div>
  );
};
