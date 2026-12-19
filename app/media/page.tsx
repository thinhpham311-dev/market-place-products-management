'use client';

import React from 'react';
import { useAppSelector } from '@/store/hooks';
import { useHydrated } from '@/store/StoreProvider';
import { isSuperAdmin } from '@/lib/auth/permissions';
import { AccessDenied } from '@/components/ui/AccessDenied';
import { CloudinaryMediaManager } from '@/components/dashboard/media/CloudinaryMediaManager';

export default function MediaLibraryPage() {
  const isHydrated = useHydrated();
  const user = useAppSelector((s) => s.auth.user);
  const isSuper = isSuperAdmin(user);

  if (!isHydrated) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-16 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-3 h-80 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
          <div className="lg:col-span-9 h-80 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!isSuper) {
    return (
      <AccessDenied
        featureName="Thư viện ảnh Cloudinary (Media)"
        allowedRoles={['SUPER_ADMIN']}
        description="Trang quản lý thư mục và tệp hình ảnh Cloudinary chỉ dành riêng cho tài khoản có vai trò SUPER_ADMIN."
      />
    );
  }

  return <CloudinaryMediaManager />;
}
