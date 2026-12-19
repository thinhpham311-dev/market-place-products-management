'use client';

import React from 'react';
import { DashboardApiError } from '@/store/slices/uiSlice';
import { toUserFriendlyErrorMessage } from '@/lib/http/handleAxiosError';
import { Icons } from '@/components/ui/Icons';

interface ApiErrorFallbackProps {
  apiError: DashboardApiError | undefined;
  isRetrying: boolean;
  onRetry: () => void;
}

export const ApiErrorFallback: React.FC<ApiErrorFallbackProps> = ({
  apiError,
  isRetrying,
  onRetry,
}) => {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 animate-fade-in"
    >
      <div className="max-w-md w-full rounded-3xl border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-lg">
        <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
          <Icons.AlertTriangle size={28} />
        </div>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 mb-2">
          Tạm thời gián đoạn
        </span>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Chưa thể tải thông tin trang quản lý
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
          {toUserFriendlyErrorMessage(apiError?.message, apiError?.status ?? 500)}
        </p>
        <div className="mt-6 flex items-center justify-center">
          <button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white shadow-sm transition-all cursor-pointer"
          >
            <Icons.RefreshCw size={14} className={isRetrying ? 'animate-spin' : ''} />
            <span>{isRetrying ? 'Đang thử lại...' : 'Thử lại'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
