'use client';

import React, { useMemo, useState } from 'react';
import { Icons } from '@/components/ui/Icons';

export interface ProductThumbnailProps {
  thumbnail?: string;
  images?: string[];
  alt: string;
  activeIndex?: number;
  className?: string;
  imgClassName?: string;
  showCountBadge?: boolean;
  iconSize?: number;
}

function normalizeCandidateUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed === 'product_thumb' ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed.includes('undefined')
  ) {
    return null;
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  }
  if (trimmed.startsWith('res.cloudinary.com/')) {
    return `https://${trimmed}`;
  }
  return null;
}

export function getProductImageCandidates(
  thumbnail?: string,
  images?: string[]
): string[] {
  const list: string[] = [];
  const normThumb = normalizeCandidateUrl(thumbnail);
  if (normThumb) list.push(normThumb);

  if (Array.isArray(images)) {
    for (const img of images) {
      const norm = normalizeCandidateUrl(img);
      if (norm && !list.includes(norm)) {
        list.push(norm);
      }
    }
  }

  return list;
}

export const ProductThumbnail: React.FC<ProductThumbnailProps> = ({
  thumbnail,
  images,
  alt,
  activeIndex = 0,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  showCountBadge = false,
  iconSize = 20,
}) => {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  const candidates = useMemo(
    () => getProductImageCandidates(thumbnail, images),
    [thumbnail, images]
  );

  const orderedCandidates = useMemo(() => {
    if (candidates.length === 0) return [];
    const safeIdx = Math.min(Math.max(activeIndex, 0), candidates.length - 1);
    if (safeIdx === 0) return candidates;
    return [
      candidates[safeIdx],
      ...candidates.filter((_, idx) => idx !== safeIdx),
    ];
  }, [candidates, activeIndex]);

  const currentSrc = orderedCandidates.find((url) => !failedUrls[url]) || null;
  const validCount = candidates.filter((url) => !failedUrls[url]).length;

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}
    >
      {currentSrc ? (
        <img
          src={currentSrc}
          alt={alt}
          loading="lazy"
          onError={() => {
            setFailedUrls((prev) =>
              prev[currentSrc] ? prev : { ...prev, [currentSrc]: true }
            );
          }}
          className={imgClassName}
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-2">
          <Icons.ImageIcon size={iconSize} />
        </div>
      )}

      {showCountBadge && validCount > 1 && (
        <span
          className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[9px] font-mono font-bold backdrop-blur-xs pointer-events-none"
          title={`${validCount} hình ảnh`}
        >
          <Icons.ImageIcon size={9} />
          {validCount}
        </span>
      )}
    </div>
  );
};
