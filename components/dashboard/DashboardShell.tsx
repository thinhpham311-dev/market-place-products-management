'use client';

import React, { Suspense, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectDashboardMetrics } from '@/store/selectors/metricsSelectors';
import {
  setActiveTab,
  setSidebarCollapsed,
  setMobileDrawerOpen,
  setGlobalSearch,
  clearToast,
  clearApiErrors,
} from '@/store/slices/uiSlice';
import { useDashboardSession } from '@/hooks/useDashboardSession';
import { Sidebar, TabType, TAB_ROUTES } from '@/components/dashboard/Sidebar';
import { Header } from '@/components/dashboard/Header';
import { AccessDenied } from '@/components/ui/AccessDenied';
import { useThemeSync } from '@/components/ui/ThemeToggle';
import { useLanguageSync } from '@/lib/i18n/useTranslation';
import { isCategoryManager, isSuperAdmin } from '@/lib/auth/permissions';
import { ToastAlert } from './shell/ToastAlert';
import { ApiErrorFallback } from './shell/ApiErrorFallback';

const AUTH_PATHS = ['/login', '/sign-in', '/register', '/sign-up'];

function getActiveTabFromPathname(pathname: string): TabType {
  if (pathname.startsWith('/shops')) return 'shops';
  if (pathname.startsWith('/products')) return 'products';
  if (pathname.startsWith('/inventory')) return 'inventory';
  if (pathname.startsWith('/categories')) return 'categories';
  if (pathname.startsWith('/media')) return 'media';
  if (pathname.startsWith('/analytics')) return 'analytics';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'overview';
}

export const DashboardShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();

  useThemeSync();
  useLanguageSync();

  const isAuthPage = AUTH_PATHS.includes(pathname);
  const currentTab = getActiveTabFromPathname(pathname);

  const {
    isHydrated,
    signedIn,
    user,
    isCheckingAuth,
    isRetryingApi,
    handleRetryApiErrors,
    handleLogout,
  } = useDashboardSession(pathname, isAuthPage);

  const categories = useAppSelector((s) => s.categories.items);
  const metrics = useAppSelector(selectDashboardMetrics);
  const sidebarCollapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const mobileDrawerOpen = useAppSelector((s) => s.ui.mobileDrawerOpen);
  const globalSearch = useAppSelector((s) => s.ui.globalSearch);
  const toastMessage = useAppSelector((s) => s.ui.toastMessage);
  const toastType = useAppSelector((s) => s.ui.toastType ?? 'success');
  const apiErrors = useAppSelector((s) => s.ui.apiErrors ?? []);

  useEffect(() => {
    if (!isAuthPage) {
      dispatch(setActiveTab(currentTab));
    }
  }, [currentTab, isAuthPage, dispatch]);

  useEffect(() => {
    const handleResize = () => {
      if (typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024) {
        dispatch(setSidebarCollapsed(true));
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [dispatch]);

  const handleSelectTab = (tab: TabType) => {
    dispatch(setActiveTab(tab));
    const targetRoute = TAB_ROUTES[tab];
    if (user?.id) {
      const [basePath, existingQuery] = targetRoute.split('?');
      const params = new URLSearchParams(existingQuery || '');
      params.set('clientId', user.id);
      router.push(`${basePath}?${params.toString()}`);
      return;
    }
    router.push(targetRoute);
  };

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <ToastAlert
          message={toastMessage}
          type={toastType}
          topOffsetClass="top-6"
          onDismiss={() => dispatch(clearToast())}
        />
        <Suspense fallback={null}>{children}</Suspense>
      </div>
    );
  }

  if (!isHydrated || isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium animate-pulse">
            Đang khôi phục phiên làm việc...
          </p>
        </div>
      </div>
    );
  }

  if (!signedIn) {
    return null;
  }

  const isSuper = isSuperAdmin(user);
  const isCatManager = isCategoryManager(user);
  const isProductOrInventory =
    pathname.startsWith('/products') || pathname.startsWith('/inventory');
  const isMediaPage = pathname.startsWith('/media');

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <ToastAlert
        message={toastMessage}
        type={toastType}
        topOffsetClass="top-20"
        onDismiss={() => dispatch(clearToast())}
      />

      <Sidebar
        activeTab={currentTab}
        setActiveTab={handleSelectTab}
        collapsed={sidebarCollapsed}
        setCollapsed={(v) => dispatch(setSidebarCollapsed(v))}
        mobileOpen={mobileDrawerOpen}
        setMobileOpen={(v) => dispatch(setMobileDrawerOpen(v))}
        productCounts={{
          total: metrics.totalProducts,
          lowStock: metrics.lowStockProducts + metrics.outOfStockProducts,
          categories: categories.length,
        }}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onOpenCreateProduct={() => router.push('/products/new')}
          onOpenMobileMenu={() => dispatch(setMobileDrawerOpen(true))}
          searchQuery={globalSearch}
          setSearchQuery={(v) => dispatch(setGlobalSearch(v))}
          lowStockCount={metrics.lowStockProducts + metrics.outOfStockProducts}
          apiErrors={apiErrors}
          onRetryApiErrors={() => void handleRetryApiErrors()}
          onClearApiErrors={() => dispatch(clearApiErrors())}
          user={user}
          onLogout={handleLogout}
          canCreateProduct={!isCatManager}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {isMediaPage && !isSuper ? (
            <AccessDenied
              featureName="Thư viện ảnh Cloudinary (Media)"
              allowedRoles={['SUPER_ADMIN']}
              description="Trang quản lý thư mục và tệp hình ảnh Cloudinary chỉ dành riêng cho tài khoản có vai trò SUPER_ADMIN."
            />
          ) : isCatManager && isProductOrInventory ? (
            <AccessDenied
              featureName={
                pathname.startsWith('/inventory')
                  ? 'Quản lý Tồn kho'
                  : 'Quản lý Sản phẩm'
              }
              restrictedRole="CATEGORY_MANAGER"
              description="Tài khoản có vai trò CATEGORY_MANAGER chỉ được phân quyền quản lý Danh mục & Thương hiệu, không có quyền truy cập vào các trang Quản lý Sản phẩm và Tồn kho."
            />
          ) : apiErrors.length > 0 ? (
            <ApiErrorFallback
              apiError={apiErrors[0]}
              isRetrying={isRetryingApi}
              onRetry={() => void handleRetryApiErrors()}
            />
          ) : (
            <Suspense fallback={null}>{children}</Suspense>
          )}
        </main>
      </div>
    </div>
  );
};
