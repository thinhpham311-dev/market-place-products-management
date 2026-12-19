'use client';

import React, { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { showErrorToast, showToast } from '@/store/slices/uiSlice';
import { IShop, IWarehouse } from '@/types/scope';
import { WarehouseRole, WarehouseRoleAssignment } from '@/types/warehouse';
import { WarehouseService } from '@/services/WarehouseService';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';
import { useWarehousePermissions } from '@/lib/auth/permissions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icons } from '@/components/ui/Icons';
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal';

interface WarehouseRolesPanelProps {
  shops: IShop[];
  warehouses: IWarehouse[];
  activeShopId: string;
  activeWarehouseId: string;
}

const ROLE_OPTIONS: { value: WarehouseRole; label: string; desc: string }[] = [
  {
    value: 'WAREHOUSE_STAFF',
    label: 'WAREHOUSE_STAFF (Nhân viên kho)',
    desc: 'Xem tồn kho, thẻ kho, phiếu kho, thực hiện nhập kho và thao tác nhận/chuyển hàng',
  },
  {
    value: 'WAREHOUSE_MANAGER',
    label: 'WAREHOUSE_MANAGER (Trưởng kho)',
    desc: 'Cập nhật kho, nhập/xuất/kiểm kê cân bằng kho và tạo phiếu điều chuyển',
  },
  {
    value: 'SHOP_OWNER',
    label: 'SHOP_OWNER (Chủ cửa hàng)',
    desc: 'Toàn quyền quản lý kho trực thuộc cửa hàng và phân quyền nhân sự',
  },
  {
    value: 'SUPER_ADMIN',
    label: 'SUPER_ADMIN (Quản trị hệ thống)',
    desc: 'Toàn quyền trên toàn bộ hệ thống kho hàng',
  },
];

const ROLE_BADGE_VARIANT: Record<
  WarehouseRole,
  'purple' | 'info' | 'warning' | 'success'
> = {
  SUPER_ADMIN: 'purple',
  SHOP_OWNER: 'info',
  WAREHOUSE_MANAGER: 'warning',
  WAREHOUSE_STAFF: 'success',
};

export const WarehouseRolesPanel: React.FC<WarehouseRolesPanelProps> = ({
  shops,
  warehouses,
  activeShopId,
  activeWarehouseId,
}) => {
  const dispatch = useAppDispatch();
  const perms = useWarehousePermissions();
  const accounts = useAppSelector((s) => s.auth.accounts?.items || []);
  const currentUser = useAppSelector((s) => s.auth.user);

  const defaultUserId =
    currentUser?.id || accounts[0]?.user?.id || '66f1a2b3c4d5e6f7a8b9c0d2';

  const [lookupUserId, setLookupUserId] = useState<string>(defaultUserId);
  const [reloadKey, setReloadKey] = useState(0);
  const [assignments, setAssignments] = useState<WarehouseRoleAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Assign form state
  const [assignUserId, setAssignUserId] = useState<string>(defaultUserId);
  const [assignRole, setAssignRole] = useState<WarehouseRole>('WAREHOUSE_MANAGER');
  const [assignShopId, setAssignShopId] = useState<string>(
    activeShopId !== 'all' ? activeShopId : shops[0]?.id || '',
  );
  const [assignWarehouseId, setAssignWarehouseId] = useState<string>(
    activeWarehouseId !== 'all' ? activeWarehouseId : '',
  );
  const [isAssigning, setIsAssigning] = useState(false);

  // Revoke confirm modal
  const [revokingItem, setRevokingItem] = useState<WarehouseRoleAssignment | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  useEffect(() => {
    const cleanId = lookupUserId.trim();
    if (!cleanId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await WarehouseService.getUserAssignments(cleanId);
        if (!cancelled) setAssignments(list);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(getApiErrorMessage(err));
          setAssignments([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [lookupUserId, reloadKey]);

  const triggerReload = () => setReloadKey((k) => k + 1);

  const scopedWarehouses = assignShopId
    ? warehouses.filter((w) => w.shopId === assignShopId)
    : warehouses;

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId.trim()) {
      dispatch(showErrorToast('Vui lòng chọn hoặc nhập User ID cần phân quyền.'));
      return;
    }

    setIsAssigning(true);
    try {
      const created = await WarehouseService.assignUserRole({
        userId: assignUserId.trim(),
        role: assignRole,
        shopId: assignShopId || undefined,
        warehouseId: assignWarehouseId || undefined,
      });

      dispatch(
        showToast(
          `Đã phân quyền ${assignRole} cho người dùng ${assignUserId.trim()} thành công!`,
        ),
      );

      if (assignUserId.trim() === lookupUserId.trim()) {
        if (created) {
          setAssignments((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
        } else {
          triggerReload();
        }
      } else {
        setLookupUserId(assignUserId.trim());
      }
    } catch (err) {
      dispatch(showErrorToast(getApiErrorMessage(err)));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokingItem) return;
    setIsRevoking(true);
    try {
      await WarehouseService.revokeUserAssignment(revokingItem.id);
      setAssignments((prev) => prev.filter((a) => a.id !== revokingItem.id));
      dispatch(showToast(`Đã thu hồi quyền ${revokingItem.role} thành công.`));
      setRevokingItem(null);
    } catch (err) {
      dispatch(showErrorToast(getApiErrorMessage(err)));
    } finally {
      setIsRevoking(false);
    }
  };

  const resolveShopName = (shopId?: string, shopName?: string) => {
    if (shopName) return shopName;
    if (!shopId) return 'Toàn hệ thống';
    const found = shops.find((s) => s.id === shopId);
    return found ? `${found.name} (${found.code})` : shopId;
  };

  const resolveWarehouseName = (whId?: string, whName?: string) => {
    if (whName) return whName;
    if (!whId) return 'Tất cả kho trong Shop';
    const found = warehouses.find((w) => w.id === whId);
    return found ? `[${found.code}] ${found.name}` : whId;
  };

  return (
    <div className="space-y-5">
      {/* Assign Role Form (SUPER_ADMIN / SHOP_OWNER only) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Icons.ShieldCheck size={16} className="text-indigo-600 dark:text-indigo-400" />
              Phân quyền Nhân sự Kho (POST /assign-role)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Gán vai trò quản lý / nhân viên kho theo phân cấp Cửa hàng & Kho hàng. Chỉ{' '}
              <strong>SUPER_ADMIN</strong> hoặc <strong>SHOP_OWNER</strong> có quyền thực hiện.
            </p>
          </div>
          {!perms.canAssignRoles && (
            <Badge variant="warning">Chỉ xem (Cần quyền SUPER_ADMIN / SHOP_OWNER)</Badge>
          )}
        </div>

        <form onSubmit={handleAssignSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nhân sự / User ID *
            </label>
            <select
              disabled={!perms.canAssignRoles}
              value={
                accounts.some((a) => a.user.id === assignUserId) ? assignUserId : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setAssignUserId(e.target.value);
                }
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500 mb-1.5"
            >
              {accounts.map((acc) => (
                <option key={acc.email} value={acc.user.id || acc.email}>
                  {acc.user.userName} ({acc.email})
                </option>
              ))}
              <option value="__custom__">-- Nhập User ID thủ công --</option>
            </select>
            <input
              type="text"
              required
              disabled={!perms.canAssignRoles}
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              placeholder="MongoDB ObjectId / User ID"
              className="w-full px-3 py-1.5 font-mono text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Vai trò được gán *
            </label>
            <select
              disabled={!perms.canAssignRoles}
              value={assignRole}
              onChange={(e) => setAssignRole(e.target.value as WarehouseRole)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-slate-400 mt-1">
              {ROLE_OPTIONS.find((r) => r.value === assignRole)?.desc}
            </p>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Phạm vi Cửa hàng (Shop)
            </label>
            <select
              disabled={!perms.canAssignRoles}
              value={assignShopId}
              onChange={(e) => {
                setAssignShopId(e.target.value);
                setAssignWarehouseId('');
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
            >
              <option value="">-- Không giới hạn Shop --</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.code}] {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-between">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Phạm vi Kho hàng (Warehouse)
              </label>
              <select
                disabled={!perms.canAssignRoles}
                value={assignWarehouseId}
                onChange={(e) => setAssignWarehouseId(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
              >
                <option value="">-- Tất cả kho trong Shop --</option>
                {scopedWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2.5 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!perms.canAssignRoles}
                isLoading={isAssigning}
                leftIcon={<Icons.UserCheck size={14} />}
              >
                Cấp quyền Kho
              </Button>
            </div>
          </div>
        </form>
      </div>

      {/* Inspect User Assignments */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Danh sách Phân quyền theo Người dùng (GET /user-assignments/:userId)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chọn tài khoản hoặc nhập User ID để kiểm tra và thu hồi quyền (DELETE /assignments/:assignmentId).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={
                accounts.some((a) => a.user.id === lookupUserId) ? lookupUserId : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setLookupUserId(e.target.value);
                }
              }}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
            >
              {accounts.map((acc) => (
                <option key={acc.email} value={acc.user.id || acc.email}>
                  {acc.user.userName}
                </option>
              ))}
              <option value="__custom__">User ID tùy chỉnh</option>
            </select>

            <input
              type="text"
              value={lookupUserId}
              onChange={(e) => setLookupUserId(e.target.value)}
              placeholder="Nhập User ID..."
              className="w-48 px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-indigo-500"
            />

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => triggerReload()}
              leftIcon={<Icons.RefreshCw size={13} className={loading ? 'animate-spin' : ''} />}
            >
              Tải quyền
            </Button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <Icons.AlertTriangle size={15} className="shrink-0" />
            <span>Chưa tải được danh sách phân quyền từ API: {errorMsg}</span>
          </div>
        )}

        <div className="overflow-x-auto custom-scrollbar rounded-xl border border-slate-200/80 dark:border-slate-800">
          <table className="w-full min-w-[680px] text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">Vai trò</th>
                <th className="py-3 px-4 font-semibold">Phạm vi Cửa hàng</th>
                <th className="py-3 px-4 font-semibold">Phạm vi Kho hàng</th>
                <th className="py-3 px-4 font-semibold">Ngày cấp</th>
                <th className="py-3 px-4 font-semibold text-right">Thu hồi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Đang tải danh sách phân quyền...
                  </td>
                </tr>
              ) : assignments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Chưa có bản ghi phân quyền nào cho User ID{' '}
                    <span className="font-mono font-semibold">{lookupUserId}</span>.
                  </td>
                </tr>
              ) : (
                assignments.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <Badge variant={ROLE_BADGE_VARIANT[item.role] || 'default'}>
                        {item.role}
                      </Badge>
                      <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                        ID: {item.id}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                      {resolveShopName(item.shopId, item.shopName)}
                    </td>
                    <td className="py-3 px-4 font-medium text-emerald-700 dark:text-emerald-400">
                      {resolveWarehouseName(item.warehouseId, item.warehouseName)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleString('vi-VN')
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs text-rose-500 border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        disabled={!perms.canAssignRoles}
                        leftIcon={<Icons.Trash2 size={12} />}
                        onClick={() => setRevokingItem(item)}
                      >
                        Thu hồi
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(revokingItem)}
        isLoading={isRevoking}
        onClose={() => setRevokingItem(null)}
        onConfirm={() => void handleConfirmRevoke()}
        title="Thu hồi phân quyền kho?"
        message="Người dùng sẽ mất quyền truy cập phạm vi kho/cửa hàng này ngay lập tức."
        itemName={revokingItem?.role || ''}
        itemSubtitle={
          revokingItem
            ? `Assignment ID: ${revokingItem.id} • User: ${revokingItem.userId}`
            : ''
        }
      />
    </div>
  );
};
