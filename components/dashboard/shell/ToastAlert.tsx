'use client';

import React from 'react';
import { toUserFriendlyErrorMessage } from '@/lib/http/handleAxiosError';
import { Icons } from '@/components/ui/Icons';

interface ToastAlertProps {
  message: string | null;
  type: 'success' | 'error' | 'warning' | 'info';
  topOffsetClass?: string;
  onDismiss: () => void;
}

export const ToastAlert: React.FC<ToastAlertProps> = ({
  message,
  type,
  topOffsetClass = 'top-20',
  onDismiss,
}) => {
  if (!message) return null;
  const isError = type === 'error';

  return (
    <div
      className={`fixed ${topOffsetClass} right-6 z-50 max-w-md px-4 py-3 rounded-2xl shadow-2xl border flex items-start gap-3 animate-in slide-in-from-top-4 duration-200 ${
        isError
          ? 'bg-rose-950/95 text-white border-rose-700/80 shadow-rose-950/40'
          : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-700 dark:border-slate-200'
      }`}
    >
      <div
        className={`w-6 h-6 rounded-full text-white flex items-center justify-center shrink-0 mt-0.5 ${
          isError ? 'bg-rose-500' : 'bg-emerald-500'
        }`}
      >
        {isError ? <Icons.AlertCircle size={14} /> : <Icons.Check size={14} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold break-words">
          {isError ? toUserFriendlyErrorMessage(message, 500) : message}
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="text-slate-400 hover:text-white dark:hover:text-slate-600 transition-colors shrink-0 mt-0.5 cursor-pointer"
        title="Đóng thông báo"
      >
        <Icons.X size={14} />
      </button>
    </div>
  );
};
