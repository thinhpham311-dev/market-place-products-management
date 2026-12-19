import { AssetSourceKey } from '@/services/CloudinaryService';

export type MediaViewMode = 'grid' | 'list';
export type MediaSortMode = 'newest' | 'oldest' | 'name' | 'size';
export type MediaSourceFilter = 'all' | AssetSourceKey;

export const MEDIA_ROOT_SENTINEL = '__root__';

export function formatMediaDateLabel(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
