'use client';

import React from 'react';
import {
  CloudinaryFolder,
  CloudinaryFolderTreeNode,
} from '@/services/CloudinaryService';
import { Icons } from '@/components/ui/Icons';
import { MEDIA_ROOT_SENTINEL } from './mediaTypes';

interface MediaFolderSidebarProps {
  foldersCount: number;
  totalResourcesCount: number;
  selectedFolder: string;
  folderSearch: string;
  onFolderSearchChange: (value: string) => void;
  filteredFolders: CloudinaryFolder[];
  folderTree: CloudinaryFolderTreeNode[];
  expandedFolders: Record<string, boolean>;
  folderItemCounts: Record<string, number>;
  isLoading: boolean;
  onSelectFolder: (path: string) => void;
  onToggleExpand: (path: string) => void;
}

export const MediaFolderSidebar: React.FC<MediaFolderSidebarProps> = ({
  foldersCount,
  totalResourcesCount,
  selectedFolder,
  folderSearch,
  onFolderSearchChange,
  filteredFolders,
  folderTree,
  expandedFolders,
  folderItemCounts,
  isLoading,
  onSelectFolder,
  onToggleExpand,
}) => {
  const renderTreeNodes = (nodes: CloudinaryFolderTreeNode[]): React.ReactNode => {
    return nodes.map((node) => {
      const isSelected = selectedFolder === node.path;
      const hasChildren = node.children.length > 0;
      const isExpanded = Boolean(expandedFolders[node.path]);
      const count = folderItemCounts[node.path];

      return (
        <div key={node.path}>
          <div
            className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs transition-colors ${
              isSelected
                ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
            }`}
            style={{ paddingLeft: `${8 + node.depth * 14}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(node.path);
                }}
                className={`p-0.5 rounded cursor-pointer ${
                  isSelected
                    ? 'hover:bg-indigo-500 text-white'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400'
                }`}
                aria-label={isExpanded ? 'Thu gọn thư mục' : 'Mở rộng thư mục'}
              >
                {isExpanded ? (
                  <Icons.ChevronDown size={13} />
                ) : (
                  <Icons.ChevronRight size={13} />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}

            <button
              type="button"
              onClick={() => onSelectFolder(node.path)}
              className="flex-1 flex items-center justify-between gap-1.5 min-w-0 text-left cursor-pointer"
              title={node.path}
            >
              <span className="flex items-center gap-2 min-w-0">
                {isSelected || isExpanded ? (
                  <Icons.FolderOpen
                    size={15}
                    className={isSelected ? 'text-white shrink-0' : 'text-amber-500 shrink-0'}
                  />
                ) : (
                  <Icons.Folder
                    size={15}
                    className={isSelected ? 'text-white shrink-0' : 'text-amber-500 shrink-0'}
                  />
                )}
                <span className="truncate">{node.name}</span>
              </span>
              {typeof count === 'number' && count > 0 && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md shrink-0 ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          </div>

          {hasChildren && isExpanded && (
            <div className="mt-0.5">{renderTreeNodes(node.children)}</div>
          )}
        </div>
      );
    });
  };

  return (
    <aside className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-3.5 space-y-3">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Thư mục ({foldersCount})
        </span>
        {selectedFolder && (
          <button
            type="button"
            onClick={() => onSelectFolder('')}
            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Xem tất cả
          </button>
        )}
      </div>

      {/* Search Folders */}
      <div className="relative">
        <Icons.Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
        <input
          type="text"
          value={folderSearch}
          onChange={(e) => onFolderSearchChange(e.target.value)}
          placeholder="Lọc thư mục..."
          className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
        />
      </div>

      {/* Root Shortcuts */}
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => onSelectFolder('')}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
            selectedFolder === ''
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Icons.Cloud size={15} className="shrink-0" />
            <span>Tất cả hình ảnh</span>
          </span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
              selectedFolder === ''
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            {totalResourcesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFolder(MEDIA_ROOT_SENTINEL)}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
            selectedFolder === MEDIA_ROOT_SENTINEL
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Icons.Folder size={15} className="shrink-0" />
            <span>Thư mục gốc (Root)</span>
          </span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
              selectedFolder === MEDIA_ROOT_SENTINEL
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            {folderItemCounts[MEDIA_ROOT_SENTINEL] || 0}
          </span>
        </button>
      </div>

      {/* Folder Tree or Flat Filtered List */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 max-h-[480px] overflow-y-auto custom-scrollbar space-y-0.5">
        {folderSearch.trim() ? (
          filteredFolders.length > 0 ? (
            filteredFolders.map((folder) => {
              const isSelected = selectedFolder === folder.path;
              return (
                <button
                  key={folder.path}
                  type="button"
                  onClick={() => onSelectFolder(folder.path)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icons.Folder
                      size={14}
                      className={
                        isSelected ? 'text-white shrink-0' : 'text-amber-500 shrink-0'
                      }
                    />
                    <span className="truncate font-mono text-[11px]">{folder.path}</span>
                  </span>
                  {folderItemCounts[folder.path] ? (
                    <span className="text-[10px] font-mono opacity-80">
                      {folderItemCounts[folder.path]}
                    </span>
                  ) : null}
                </button>
              );
            })
          ) : (
            <p className="text-[11px] text-slate-400 text-center py-4">
              Không tìm thấy thư mục khớp
            </p>
          )
        ) : folderTree.length > 0 ? (
          renderTreeNodes(folderTree)
        ) : isLoading ? (
          <div className="space-y-1.5 px-1 py-1 animate-pulse">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1.5">
                <div className="flex items-center gap-2 flex-1">
                  <div className="w-4 h-4 rounded bg-slate-200/80 dark:bg-slate-800 shrink-0" />
                  <div
                    className="h-3 rounded bg-slate-200/80 dark:bg-slate-800"
                    style={{ width: `${55 + ((idx * 17) % 35)}%` }}
                  />
                </div>
                <div className="w-6 h-4 rounded bg-slate-200/70 dark:bg-slate-800 shrink-0" />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 text-center py-4">
            Chưa có thư mục nào
          </p>
        )}
      </div>
    </aside>
  );
};
