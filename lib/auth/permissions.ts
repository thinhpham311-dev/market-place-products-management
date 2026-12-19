import { useAppSelector } from '@/store/hooks';

export const CATEGORY_BRAND_ALLOWED_ROLES = [
  'SUPER_ADMIN',
  'SHOP_OWNER',
  'CATEGORY_MANAGER',
  'CATALOG_SPECIALIST',
  'ADMIN',
  'OWNER',
  'STORE_OWNER',
  'SHOP',
  'CHỦ_GIAN_HÀNG',
  'QUẢN_TRỊ_VIÊN',
] as const;

export type CategoryBrandRole = (typeof CATEGORY_BRAND_ALLOWED_ROLES)[number];

/**
 * Normalizes role string to uppercase with underscores (e.g. "Category Manager" -> "CATEGORY_MANAGER", "super_admin" -> "SUPER_ADMIN")
 */
export function normalizeRoleKey(roleOrAuthority?: string | null): string {
  if (!roleOrAuthority || typeof roleOrAuthority !== 'string') return '';
  return roleOrAuthority.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

/**
 * Checks whether user has the CATEGORY_MANAGER role (and not an overriding SUPER_ADMIN / ADMIN role).
 */
export function isCategoryManager(
  user?: { role?: string; authority?: string[] } | null
): boolean {
  if (!user) return false;

  const normalizedRole = normalizeRoleKey(user.role);
  if (normalizedRole === 'SUPER_ADMIN' || normalizedRole === 'ADMIN') {
    return false;
  }

  if (normalizedRole === 'CATEGORY_MANAGER') {
    return true;
  }

  if (Array.isArray(user.authority)) {
    const authKeys = user.authority.map((a) => normalizeRoleKey(a));
    if (authKeys.includes('SUPER_ADMIN') || authKeys.includes('ADMIN')) {
      return false;
    }
    if (authKeys.includes('CATEGORY_MANAGER')) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether user has SUPER_ADMIN role (Platform Root).
 */
export function isSuperAdmin(
  user?: { role?: string; authority?: string[]; email?: string } | null
): boolean {
  if (!user) return false;

  // Root platform administrator account is ALWAYS Super Admin
  if (user.email && user.email.toLowerCase().trim() === 'admin@novashop.vn') {
    return true;
  }

  const normalizedRole = normalizeRoleKey(user.role);
  const authKeys = Array.isArray(user.authority)
    ? user.authority.map((a) => normalizeRoleKey(a))
    : [];

  // Explicit SUPER_ADMIN role or authority takes highest precedence
  if (normalizedRole === 'SUPER_ADMIN' || authKeys.includes('SUPER_ADMIN')) {
    return true;
  }

  // If user role is explicitly SHOP_OWNER or merchant-only role without SUPER_ADMIN
  if (
    normalizedRole === 'SHOP_OWNER' ||
    normalizedRole === 'STORE_OWNER' ||
    normalizedRole === 'SHOP' ||
    normalizedRole === 'OWNER' ||
    normalizedRole === 'CHỦ_GIAN_HÀNG'
  ) {
    return false;
  }

  // Role ADMIN acts as Super Admin if NOT explicitly a shop owner account
  if (normalizedRole === 'ADMIN' || authKeys.includes('ADMIN')) {
    if (
      !authKeys.includes('SHOP_OWNER') &&
      !authKeys.includes('STORE_OWNER') &&
      user.email?.toLowerCase().trim() !== 'owneradmin@novashop.vn'
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether user has SHOP_OWNER role (Merchant Scope - Chuỗi Cửa Hàng).
 */
export function isShopOwner(
  user?: { role?: string; authority?: string[]; email?: string } | null
): boolean {
  if (!user) return false;

  // Super Admin is platform root administrator, NEVER a shop owner
  if (isSuperAdmin(user)) {
    return false;
  }

  // Explicit shop owner accounts
  if (
    user.email &&
    (user.email.toLowerCase().trim() === 'owneradmin@novashop.vn' ||
      user.email.toLowerCase().trim() === 'owner@novashop.vn')
  ) {
    return true;
  }

  const normalizedRole = normalizeRoleKey(user.role);
  const authKeys = Array.isArray(user.authority)
    ? user.authority.map((a) => normalizeRoleKey(a))
    : [];

  // If explicitly designated as SHOP_OWNER, STORE_OWNER, SHOP, OWNER
  if (
    normalizedRole === 'SHOP_OWNER' ||
    normalizedRole === 'STORE_OWNER' ||
    normalizedRole === 'OWNER' ||
    normalizedRole === 'SHOP' ||
    normalizedRole === 'CHỦ_GIAN_HÀNG'
  ) {
    return true;
  }

  // If authorities include SHOP_OWNER, STORE_OWNER, or SHOP
  if (
    authKeys.includes('SHOP_OWNER') ||
    authKeys.includes('STORE_OWNER') ||
    authKeys.includes('OWNER') ||
    authKeys.includes('SHOP') ||
    authKeys.includes('CHỦ_GIAN_HÀNG')
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether user has permission to access product and inventory management pages.
 * Role CATEGORY_MANAGER is blocked from accessing products and inventory.
 */
export function canAccessProductsAndInventory(
  user?: { role?: string; authority?: string[] } | null
): boolean {
  if (!user) return false;
  if (isCategoryManager(user)) {
    return false;
  }
  return true;
}

/**
 * Checks whether a user has permissions to view category/brand list and controls to edit them.
 * Authorized roles: SUPER_ADMIN, CATEGORY_MANAGER, CATALOG_SPECIALIST.
 */
export function canManageCategoryAndBrand(
  user?: { role?: string; authority?: string[] } | null
): boolean {
  if (!user) return false;

  const allowedRoles = new Set<string>(CATEGORY_BRAND_ALLOWED_ROLES);

  // 1. Check user.role
  if (user.role && allowedRoles.has(normalizeRoleKey(user.role))) {
    return true;
  }

  // 2. Check user.authority array
  if (Array.isArray(user.authority)) {
    for (const auth of user.authority) {
      if (typeof auth === 'string' && allowedRoles.has(normalizeRoleKey(auth))) {
        return true;
      }
    }
  }

  return false;
}

export function resolveRoleAndAuthorities(params: {
  email: string;
  shopRole?: string;
  metadataRole?: string;
  shopRoles?: string[];
  metadataRoles?: string[];
  jwtRoles?: string[];
  fallbackRole?: string;
  fallbackAuthorities?: string[];
  includeAdminInSuperAdmin?: boolean;
}): { role: string; authority: string[] } {
  const {
    email,
    shopRole,
    metadataRole,
    shopRoles = [],
    metadataRoles = [],
    jwtRoles = [],
    fallbackRole,
    fallbackAuthorities = [],
    includeAdminInSuperAdmin = false,
  } = params;

  const cleanEmail = email.trim().toLowerCase();
  const rawRoles: string[] =
    (shopRoles.length > 0 && shopRoles) ||
    (metadataRoles.length > 0 && metadataRoles) ||
    (jwtRoles.length > 0 && jwtRoles) ||
    (shopRole ? [shopRole] : []) ||
    (metadataRole ? [metadataRole] : []) ||
    (fallbackAuthorities.length > 0 && fallbackAuthorities) ||
    ['SHOP_OWNER'];

  const normalizedRawRoles = rawRoles.map((r) => normalizeRoleKey(r));

  const isRootSuperAdmin =
    cleanEmail === 'admin@novashop.vn' ||
    cleanEmail.startsWith('admin@') ||
    normalizedRawRoles.includes('SUPER_ADMIN') ||
    normalizeRoleKey(shopRole) === 'SUPER_ADMIN' ||
    normalizeRoleKey(metadataRole) === 'SUPER_ADMIN' ||
    fallbackRole === 'SUPER_ADMIN';

  let resolvedRole = '';
  if (isRootSuperAdmin) {
    resolvedRole = 'SUPER_ADMIN';
  } else if (
    cleanEmail === 'catmanager@novashop.vn' ||
    cleanEmail === 'category@novashop.vn' ||
    normalizedRawRoles.includes('CATEGORY_MANAGER') ||
    normalizeRoleKey(shopRole) === 'CATEGORY_MANAGER' ||
    fallbackRole === 'CATEGORY_MANAGER'
  ) {
    resolvedRole = 'CATEGORY_MANAGER';
  } else if (
    cleanEmail === 'catalog@novashop.vn' ||
    normalizedRawRoles.includes('CATALOG_SPECIALIST') ||
    normalizeRoleKey(shopRole) === 'CATALOG_SPECIALIST' ||
    fallbackRole === 'CATALOG_SPECIALIST'
  ) {
    resolvedRole = 'CATALOG_SPECIALIST';
  } else if (
    cleanEmail === 'owneradmin@novashop.vn' ||
    cleanEmail === 'owner@novashop.vn' ||
    normalizedRawRoles.includes('SHOP_OWNER') ||
    normalizedRawRoles.includes('SHOP') ||
    normalizedRawRoles.includes('STORE_OWNER') ||
    normalizedRawRoles.includes('OWNER') ||
    normalizedRawRoles.includes('CHỦ_GIAN_HÀNG') ||
    fallbackRole === 'SHOP_OWNER'
  ) {
    resolvedRole = 'SHOP_OWNER';
  } else if (normalizedRawRoles.includes('ADMIN')) {
    resolvedRole = 'SUPER_ADMIN';
  } else {
    resolvedRole = fallbackRole || 'SHOP_OWNER';
  }

  const apiRolesFromSource: string[] | null =
    (shopRoles.length > 0 && shopRoles) ||
    (metadataRoles.length > 0 && metadataRoles) ||
    (jwtRoles.length > 0 && jwtRoles) ||
    (shopRole && !includeAdminInSuperAdmin ? [shopRole] : null) ||
    null;

  let authority: string[] = [];
  if (resolvedRole === 'SUPER_ADMIN') {
    const baseRoles = apiRolesFromSource || rawRoles;
    authority = Array.from(
      new Set([
        'SUPER_ADMIN',
        ...(includeAdminInSuperAdmin ? ['admin'] : []),
        ...baseRoles,
      ])
    );
  } else if (resolvedRole === 'SHOP_OWNER') {
    const baseRoles = apiRolesFromSource || rawRoles;
    authority = Array.from(new Set([...baseRoles, 'SHOP_OWNER'])).filter(
      (r) => normalizeRoleKey(r) !== 'SUPER_ADMIN'
    );
  } else if (apiRolesFromSource && apiRolesFromSource.length > 0) {
    authority = apiRolesFromSource;
  } else {
    authority = [resolvedRole];
  }

  return { role: resolvedRole, authority };
}

/**
 * React hook to quickly inspect category & brand permission in components.
 */
export function useCategoryBrandPermission() {
  const user = useAppSelector((s) => s.auth.user);
  const canManage = canManageCategoryAndBrand(user);

  return {
    canManage,
    user,
    userRole: user?.role,
    userAuthorities: user?.authority || [],
    allowedRoles: CATEGORY_BRAND_ALLOWED_ROLES,
  };
}

/**
 * React hook to quickly inspect product & inventory permission in components.
 */
export function useProductInventoryPermission() {
  const user = useAppSelector((s) => s.auth.user);
  const isCatManager = isCategoryManager(user);
  const canAccess = canAccessProductsAndInventory(user);

  return {
    canAccess,
    isCategoryManager: isCatManager,
    user,
    userRole: user?.role,
    userAuthorities: user?.authority || [],
  };
}

export const WAREHOUSE_ALL_ROLES = [
  'SUPER_ADMIN',
  'SHOP_OWNER',
  'WAREHOUSE_MANAGER',
  'WAREHOUSE_STAFF',
] as const;

export function isWarehouseManager(
  user?: { role?: string; authority?: string[]; email?: string } | null
): boolean {
  if (!user) return false;
  const normalizedRole = normalizeRoleKey(user.role);
  const authKeys = Array.isArray(user.authority)
    ? user.authority.map((a) => normalizeRoleKey(a))
    : [];

  return (
    normalizedRole === 'WAREHOUSE_MANAGER' ||
    authKeys.includes('WAREHOUSE_MANAGER')
  );
}

export function isWarehouseStaff(
  user?: { role?: string; authority?: string[]; email?: string } | null
): boolean {
  if (!user) return false;
  const normalizedRole = normalizeRoleKey(user.role);
  const authKeys = Array.isArray(user.authority)
    ? user.authority.map((a) => normalizeRoleKey(a))
    : [];

  return (
    normalizedRole === 'WAREHOUSE_STAFF' ||
    authKeys.includes('WAREHOUSE_STAFF') ||
    authKeys.includes('WAREHOUSE') ||
    authKeys.includes('INVENTORY')
  );
}

/**
 * Matches WarehouseRouter RBAC matrix:
 * - Create/Delete warehouse & Assign/Revoke roles: SUPER_ADMIN, SHOP_OWNER
 * - Update warehouse, Outbound, Adjustment, Create Transfer: SUPER_ADMIN, SHOP_OWNER, WAREHOUSE_MANAGER
 * - View warehouse/inventory/summary/movements/receipts/transfers & Inbound: SUPER_ADMIN, SHOP_OWNER, WAREHOUSE_MANAGER, WAREHOUSE_STAFF
 */
export function getWarehousePermissions(
  user?: { role?: string; authority?: string[]; email?: string } | null
) {
  const superAdmin = isSuperAdmin(user);
  const shopOwner = isShopOwner(user);
  const whManager = isWarehouseManager(user);
  const whStaff = isWarehouseStaff(user);

  const isAdminOrOwner = superAdmin || shopOwner;
  const isManagerOrAbove = isAdminOrOwner || whManager;
  const isStaffOrAbove = isManagerOrAbove || whStaff;

  return {
    isSuperAdmin: superAdmin,
    isShopOwner: shopOwner,
    isWarehouseManager: whManager,
    isWarehouseStaff: whStaff,
    canAssignRoles: isAdminOrOwner,
    canCreateWarehouse: isAdminOrOwner,
    canDeleteWarehouse: isAdminOrOwner,
    canUpdateWarehouse: isManagerOrAbove,
    canViewWarehouse: isStaffOrAbove,
    canCreateInbound: isStaffOrAbove,
    canCreateOutbound: isManagerOrAbove,
    canCreateAdjustment: isManagerOrAbove,
    canCreateTransfer: isManagerOrAbove,
    canOperateTransfer: isStaffOrAbove,
  };
}

export function useWarehousePermissions() {
  const user = useAppSelector((s) => s.auth.user);
  return {
    ...getWarehousePermissions(user),
    user,
  };
}
