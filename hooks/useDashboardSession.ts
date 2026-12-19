'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import store from '@/store';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  clearToast,
  showToast,
  showErrorToast,
  addApiError,
  removeApiError,
  clearApiErrors,
  DashboardApiError,
} from '@/store/slices/uiSlice';
import { onSignOutSuccess } from '@/store/auth/sessionSlice';
import { userLoggedOut, setUser } from '@/store/auth/userSlice';
import { setAllProducts } from '@/store/slices/productsSlice';
import { setCategories } from '@/store/slices/categoriesSlice';
import { setBrands } from '@/store/slices/brandsSlice';
import { useHydrated } from '@/store/StoreProvider';
import { apiSignOut, apiGetShopProfile } from '@/services/AuthService';
import { refreshAccessTokenSingleFlight } from '@/services/BaseService';
import {
  getApiErrorMessage,
  toUserFriendlyErrorMessage,
} from '@/lib/http/handleAxiosError';
import {
  apiGetAllSpuList,
  extractSpuArray,
  mapSpuToProduct,
} from '@/services/ProductService';
import {
  apiGetCategoryAllList,
  extractCategoryArray,
  mapRawCategoryList,
} from '@/services/CategoryService';
import {
  apiGetBrandAllList,
  extractBrandArray,
  mapRawBrandList,
} from '@/services/BrandService';
import { isCategoryManager, resolveRoleAndAuthorities } from '@/lib/auth/permissions';
import { getJwtExpirationMs } from '@/lib/auth/jwt';
import { isRecord } from '@/lib/utils/extract';

export function useDashboardSession(pathname: string, isAuthPage: boolean) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isHydrated = useHydrated();

  const signedIn = useAppSelector((s) => s.auth.session.signedIn);
  const accessToken = useAppSelector((s) => s.auth.session.token);
  const refreshToken = useAppSelector((s) => s.auth.session.refreshToken);
  const user = useAppSelector((s) => s.auth.user);
  const toastMessage = useAppSelector((s) => s.ui.toastMessage);
  const toastType = useAppSelector((s) => s.ui.toastType ?? 'success');

  const [isRetryingApi, setIsRetryingApi] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const hasCheckedAuthRef = useRef(false);
  const lastLoadedSessionKeyRef = useRef<string | null>(null);
  const lastSyncedProfileTokenRef = useRef<string | null>(null);
  const attemptedRefreshTokensRef = useRef<Set<string>>(new Set());
  const inFlightFetchRef = useRef<Promise<void> | null>(null);

  const fetchSpuAndCategories = useCallback(
    async (isManualRetry = false): Promise<void> => {
      if (!isHydrated || isCheckingAuth || !signedIn || isAuthPage || !accessToken) {
        return;
      }

      if (!isManualRetry && inFlightFetchRef.current) {
        return inFlightFetchRef.current;
      }

      const run = async () => {
        const currentUser = store.getState().auth.user;
        const isCatManager = isCategoryManager(currentUser);

        if (isCatManager) {
          try {
            const [categoriesRes, brandsRes] = await Promise.allSettled([
              apiGetCategoryAllList(),
              apiGetBrandAllList(),
            ]);
            if (categoriesRes.status === 'fulfilled') {
              const rawCategories = extractCategoryArray(categoriesRes.value.data);
              if (Array.isArray(rawCategories)) {
                dispatch(setCategories(mapRawCategoryList(rawCategories)));
              }
              dispatch(removeApiError('/api/category/all/list'));
            }
            if (brandsRes.status === 'fulfilled') {
              const rawBrands = extractBrandArray(brandsRes.value.data);
              if (Array.isArray(rawBrands)) {
                dispatch(setBrands(mapRawBrandList(rawBrands)));
              }
              dispatch(removeApiError('/api/brand/all/list'));
            }
          } catch (err: unknown) {
            const message = getApiErrorMessage(err);
            dispatch(
              addApiError({
                id: '/api/category/all/list',
                endpoint: '/api/category/all/list',
                label: 'Danh sách danh mục',
                status: 500,
                message,
                timestamp: new Date().toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }),
              })
            );
          }
          return;
        }

        const [allProductsRes, categoriesRes, brandsRes] = await Promise.allSettled([
          apiGetAllSpuList({ limit: 50, page: 1 }),
          apiGetCategoryAllList(),
          apiGetBrandAllList(),
        ]);

        const failedErrors: DashboardApiError[] = [];
        const nowTime = new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const checkResultError = (
          res: PromiseSettledResult<{ data: unknown }>,
          endpoint: string,
          label: string
        ) => {
          if (res.status === 'rejected') {
            const reason = res.reason as {
              status?: number;
              message?: string;
              response?: { status?: number; data?: { message?: string } };
            };
            const status = reason?.status ?? reason?.response?.status ?? 500;
            const message = getApiErrorMessage(reason);
            if (status >= 500) {
              const errItem: DashboardApiError = {
                id: endpoint,
                endpoint,
                label,
                status,
                message,
                timestamp: nowTime,
              };
              failedErrors.push(errItem);
              dispatch(addApiError(errItem));
            }
            return true;
          }

          const data = res.value?.data;
          if (isRecord(data)) {
            const payloadCode = Number(
              data.code ??
                data.statusCode ??
                (typeof data.status === 'number' ? data.status : 0)
            );
            if (
              payloadCode >= 500 ||
              (data.status === 'error' && (!payloadCode || payloadCode >= 500))
            ) {
              const status = payloadCode >= 500 ? payloadCode : 500;
              const message = toUserFriendlyErrorMessage(
                typeof data.message === 'string' ? data.message : undefined,
                status
              );
              const errItem: DashboardApiError = {
                id: endpoint,
                endpoint,
                label,
                status,
                message,
                timestamp: nowTime,
              };
              failedErrors.push(errItem);
              dispatch(addApiError(errItem));
              return true;
            }
          }

          dispatch(removeApiError(endpoint));
          return false;
        };

        const allProdFailed = checkResultError(
          allProductsRes,
          '/api/product/spu/all/list',
          'Danh sách tất cả sản phẩm'
        );
        const catFailed = checkResultError(
          categoriesRes,
          '/api/category/all/list',
          'Danh sách danh mục'
        );

        if (!allProdFailed && allProductsRes.status === 'fulfilled') {
          const rawAll = extractSpuArray(allProductsRes.value.data);
          if (Array.isArray(rawAll)) {
            dispatch(
              setAllProducts(
                rawAll.map((item, idx) => mapSpuToProduct(item, idx, 'active'))
              )
            );
          }
        }

        if (!catFailed && categoriesRes.status === 'fulfilled') {
          const rawCategories = extractCategoryArray(categoriesRes.value.data);
          if (Array.isArray(rawCategories)) {
            dispatch(setCategories(mapRawCategoryList(rawCategories)));
          }
        }

        if (brandsRes.status === 'fulfilled') {
          const rawBrands = extractBrandArray(brandsRes.value.data);
          if (Array.isArray(rawBrands)) {
            dispatch(setBrands(mapRawBrandList(rawBrands)));
          }
        }

        if (failedErrors.length > 0) {
          dispatch(showErrorToast(failedErrors[0].message));
        } else if (isManualRetry) {
          dispatch(clearApiErrors());
          dispatch(showToast('Đã kết nối lại và tải dữ liệu thành công!'));
        }
      };

      const promise = run().finally(() => {
        if (inFlightFetchRef.current === promise) {
          inFlightFetchRef.current = null;
        }
      });
      inFlightFetchRef.current = promise;
      return promise;
    },
    [isHydrated, isCheckingAuth, signedIn, isAuthPage, accessToken, dispatch]
  );

  const handleRetryApiErrors = useCallback(async () => {
    setIsRetryingApi(true);
    try {
      await fetchSpuAndCategories(true);
    } finally {
      setIsRetryingApi(false);
    }
  }, [fetchSpuAndCategories]);

  useEffect(() => {
    if (!isHydrated || hasCheckedAuthRef.current) return;
    hasCheckedAuthRef.current = true;

    let isCancelled = false;

    const restoreSession = async () => {
      const state = store.getState();
      const currentToken = state?.auth?.session?.token;
      const currentSignedIn = state?.auth?.session?.signedIn;

      const expMs = getJwtExpirationMs(currentToken);
      const isExpiredOrMissing =
        !currentToken || (expMs !== null && expMs <= Date.now() + 60 * 1000);

      if (isExpiredOrMissing) {
        if (!currentSignedIn) {
          setIsCheckingAuth(false);
          return;
        }
        try {
          const newToken = await refreshAccessTokenSingleFlight();
          if (newToken && !isCancelled) {
            setIsCheckingAuth(false);
            if (isAuthPage) {
              const rawRedirectUrl =
                typeof window !== 'undefined'
                  ? new URLSearchParams(window.location.search).get('redirectUrl')
                  : null;
              router.replace(rawRedirectUrl || '/?tab=overview');
            }
            return;
          }
        } catch (err: unknown) {
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status === 401 || status === 403) {
            if (!isCancelled) {
              dispatch(onSignOutSuccess());
              dispatch(userLoggedOut());
              setIsCheckingAuth(false);
              if (!isAuthPage) {
                router.replace(`/login?redirectUrl=${encodeURIComponent(pathname)}`);
              }
            }
            return;
          }
        }
      }

      if (!isCancelled) {
        const currentUser = state?.auth?.user;
        if (currentUser?.email) {
          const cleanEmail = currentUser.email.toLowerCase().trim();
          if (cleanEmail === 'admin@novashop.vn' && currentUser.role !== 'SUPER_ADMIN') {
            dispatch(
              setUser({
                ...currentUser,
                role: 'SUPER_ADMIN',
                userName:
                  currentUser.userName && currentUser.userName !== 'Shop Admin'
                    ? currentUser.userName
                    : 'Admin Shop (Root)',
                authority: Array.from(
                  new Set(['SUPER_ADMIN', 'admin', ...(currentUser.authority || [])])
                ),
              })
            );
          } else if (
            cleanEmail === 'owneradmin@novashop.vn' &&
            currentUser.role !== 'SHOP_OWNER'
          ) {
            dispatch(
              setUser({
                ...currentUser,
                role: 'SHOP_OWNER',
                userName:
                  currentUser.userName && currentUser.userName !== 'Shop Admin'
                    ? currentUser.userName
                    : 'Owner Admin',
                authority: Array.from(
                  new Set(['SHOP_OWNER', ...(currentUser.authority || [])])
                ).filter((r) => r !== 'SUPER_ADMIN'),
              })
            );
          }
        }

        setIsCheckingAuth(false);
        if (isAuthPage && (currentSignedIn || Boolean(currentToken))) {
          const rawRedirectUrl =
            typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('redirectUrl')
              : null;
          router.replace(rawRedirectUrl || '/?tab=overview');
        }
      }
    };

    void restoreSession();

    return () => {
      isCancelled = true;
    };
  }, [isHydrated, isAuthPage, pathname, router, dispatch]);

  useEffect(() => {
    if (!signedIn) {
      lastLoadedSessionKeyRef.current = null;
      lastSyncedProfileTokenRef.current = null;
    }
  }, [signedIn]);

  const isCatManagerUser = isCategoryManager(user);
  useEffect(() => {
    if (!isHydrated || isCheckingAuth || !signedIn || isAuthPage || !accessToken) return;
    const sessionKey = `${accessToken}:${user?.id ?? ''}:${isCatManagerUser}`;
    if (lastLoadedSessionKeyRef.current === sessionKey) return;
    lastLoadedSessionKeyRef.current = sessionKey;
    void fetchSpuAndCategories(false);
  }, [
    fetchSpuAndCategories,
    isHydrated,
    isCheckingAuth,
    signedIn,
    isAuthPage,
    accessToken,
    user?.id,
    isCatManagerUser,
  ]);

  useEffect(() => {
    if (!isHydrated || isCheckingAuth || !signedIn || isAuthPage || !accessToken) return;
    if (lastSyncedProfileTokenRef.current === accessToken) return;
    lastSyncedProfileTokenRef.current = accessToken;

    let cancelled = false;

    const syncShopProfile = async () => {
      try {
        const res = await apiGetShopProfile();
        if (cancelled || !res?.data) return;

        const currentUser = store.getState().auth.user;
        const rootData = isRecord(res.data) ? res.data : {};
        const metadata = isRecord(rootData.metadata)
          ? rootData.metadata
          : isRecord(rootData.data)
            ? rootData.data
            : rootData;
        const shop = isRecord(metadata.shop)
          ? metadata.shop
          : isRecord(metadata.user)
            ? metadata.user
            : metadata;
        if (!shop.name && !shop.email && !shop._id && !shop.id) return;

        const shopRoles = Array.isArray(shop.roles) ? shop.roles.map(String) : [];
        const metaRoles = Array.isArray(metadata.roles) ? metadata.roles.map(String) : [];
        const shopEmail = typeof shop.email === 'string' ? shop.email : '';

        const { role: resolvedRole, authority: resolvedRoles } =
          resolveRoleAndAuthorities({
            email: shopEmail || currentUser?.email || '',
            shopRole: typeof shop.role === 'string' ? shop.role : undefined,
            metadataRole:
              typeof metadata.role === 'string' ? metadata.role : undefined,
            shopRoles,
            metadataRoles: metaRoles,
            fallbackRole: currentUser?.role,
            fallbackAuthorities: currentUser?.authority,
          });

        const name = String(
          shop.name ||
            shop.userName ||
            (resolvedRole === 'SUPER_ADMIN'
              ? 'Admin Shop (Root)'
              : currentUser?.userName || 'Shop Admin')
        );
        const initials = name
          .split(' ')
          .map((w: string) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();

        const resolvedShopId =
          (typeof shop._id === 'string' && shop._id) ||
          (typeof shop.id === 'string' && shop.id) ||
          currentUser?.id;

        const nextEmail = shopEmail || currentUser?.email || '';
        const nextAvatar =
          initials ||
          currentUser?.avatar ||
          (resolvedRole === 'SUPER_ADMIN' ? 'SA' : 'SO');

        const isUnchanged =
          currentUser?.id === resolvedShopId &&
          currentUser?.userName === name &&
          currentUser?.email === nextEmail &&
          currentUser?.avatar === nextAvatar &&
          currentUser?.role === resolvedRole &&
          (currentUser?.authority || []).join(',') === resolvedRoles.join(',');

        if (!isUnchanged) {
          dispatch(
            setUser({
              id: resolvedShopId,
              userName: name,
              email: nextEmail,
              avatar: nextAvatar,
              role: resolvedRole,
              authority: resolvedRoles,
            })
          );
        }
      } catch {
        // Keep current state if endpoint is temporarily unreachable
      }
    };

    void syncShopProfile();

    return () => {
      cancelled = true;
    };
  }, [isHydrated, isCheckingAuth, signedIn, isAuthPage, accessToken, dispatch]);

  useEffect(() => {
    if (!isHydrated || isCheckingAuth) return;
    if (!signedIn && !isAuthPage) {
      router.replace(`/login?redirectUrl=${encodeURIComponent(pathname)}`);
    }
  }, [isHydrated, isCheckingAuth, signedIn, isAuthPage, pathname, router]);

  useEffect(() => {
    if (!isHydrated || isCheckingAuth || !signedIn || isAuthPage || !accessToken) return;
    if (attemptedRefreshTokensRef.current.has(accessToken)) return;

    const expMs = getJwtExpirationMs(accessToken);
    if (!expMs) return;

    const refreshLeadTimeMs = 60 * 1000;
    const delayMs = Math.max(0, expMs - Date.now() - refreshLeadTimeMs);

    const timer = setTimeout(async () => {
      attemptedRefreshTokensRef.current.add(accessToken);
      try {
        await refreshAccessTokenSingleFlight();
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403) {
          dispatch(onSignOutSuccess());
          dispatch(userLoggedOut());
          router.replace('/login');
        }
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    isHydrated,
    isCheckingAuth,
    signedIn,
    isAuthPage,
    accessToken,
    refreshToken,
    dispatch,
    router,
  ]);

  useEffect(() => {
    if (!toastMessage) return;
    const duration = toastType === 'error' ? 6000 : 3500;
    const timer = setTimeout(() => {
      dispatch(clearToast());
    }, duration);
    return () => clearTimeout(timer);
  }, [toastMessage, toastType, dispatch]);

  const handleLogout = useCallback(async () => {
    try {
      await apiSignOut({
        id: user?.id,
        email: user?.email,
      });
    } catch {
      // Proceed with local logout even if upstream signout returns an error
    } finally {
      dispatch(onSignOutSuccess());
      dispatch(userLoggedOut());
      dispatch(clearApiErrors());
      dispatch(showToast('Đã đăng xuất tài khoản thành công (/api/shop/signout).'));
      router.push('/login');
    }
  }, [dispatch, router, user?.email, user?.id]);

  return {
    isHydrated,
    signedIn,
    user,
    isCheckingAuth,
    isRetryingApi,
    handleRetryApiErrors,
    handleLogout,
  };
}
