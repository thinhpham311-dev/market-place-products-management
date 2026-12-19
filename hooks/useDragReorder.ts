'use client';

import { useCallback, useState } from 'react';
import type React from 'react';

export interface UseDragReorderResult {
  draggedId: string | null;
  dragOverId: string | null;
  handleDragStart: (e: React.DragEvent, id: string) => void;
  handleDragOver: (e: React.DragEvent, id: string) => void;
  handleDragLeave: (id: string) => void;
  handleDrop: (e: React.DragEvent, targetId: string) => void;
  handleDragEnd: () => void;
}

/**
 * Shared HTML5 drag-and-drop reorder state & event handlers used by product tables,
 * product grids, and brand cards.
 */
export function useDragReorder(
  onReorder?: (sourceId: string, targetId: string) => void
): UseDragReorderResult {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const handleDragStart = useCallback((e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedId(id);
  }, []);

  const handleDragOver = useCallback(
    (e: React.DragEvent, id: string) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (draggedId && draggedId !== id && dragOverId !== id) {
        setDragOverId(id);
      }
    },
    [draggedId, dragOverId]
  );

  const handleDragLeave = useCallback((id: string) => {
    setDragOverId((current) => (current === id ? null : current));
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetId: string) => {
      e.preventDefault();
      const sourceId = e.dataTransfer.getData('text/plain') || draggedId;
      if (sourceId && targetId && sourceId !== targetId) {
        onReorder?.(sourceId, targetId);
      }
      setDraggedId(null);
      setDragOverId(null);
    },
    [draggedId, onReorder]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedId(null);
    setDragOverId(null);
  }, []);

  return {
    draggedId,
    dragOverId,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
  };
}
