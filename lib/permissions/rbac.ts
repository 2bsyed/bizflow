import type { PermissionCode, RoleCode } from '@/types/database';

export const ALL_PERMISSIONS: readonly PermissionCode[] = [
  'dashboard:view',
  'products:view',
  'products:manage',
  'inventory:view',
  'inventory:receive',
  'inventory:dispatch',
  'inventory:adjust',
  'inventory:override_negative',
  'customers:view',
  'customers:manage',
  'customers:override_credit',
  'suppliers:view',
  'suppliers:manage',
  'purchases:view',
  'purchases:manage',
  'sales:view',
  'sales:manage',
  'collections:view',
  'collections:record',
  'payments:manage',
  'cash:manage',
  'reports:view',
  'imports:manage',
  'team:manage',
  'settings:manage',
] as const;

export const ROLE_PERMISSION_MATRIX: Record<RoleCode, readonly PermissionCode[]> = {
  OWNER: ALL_PERMISSIONS,
  ADMIN: ALL_PERMISSIONS.filter((p) => p !== 'inventory:override_negative'),
  ACCOUNTANT: [
    'dashboard:view',
    'products:view',
    'inventory:view',
    'customers:view',
    'customers:manage',
    'suppliers:view',
    'suppliers:manage',
    'purchases:view',
    'purchases:manage',
    'sales:view',
    'sales:manage',
    'collections:view',
    'collections:record',
    'payments:manage',
    'cash:manage',
    'reports:view',
    'imports:manage',
  ],
  WAREHOUSE_MANAGER: [
    'dashboard:view',
    'products:view',
    'products:manage',
    'inventory:view',
    'inventory:receive',
    'inventory:dispatch',
    'inventory:adjust',
    'purchases:view',
    'sales:view',
  ],
  SALES_REPRESENTATIVE: [
    'dashboard:view',
    'products:view',
    'inventory:view',
    'customers:view',
    'customers:manage',
    'sales:view',
    'sales:manage',
    'collections:view',
    'collections:record',
  ],
};

export function hasRolePermission(role: RoleCode, permission: PermissionCode): boolean {
  if (role === 'OWNER') return true;
  return ROLE_PERMISSION_MATRIX[role]?.includes(permission) ?? false;
}

export function getRoleDisplayName(role: RoleCode): string {
  switch (role) {
    case 'OWNER':
      return 'Owner';
    case 'ADMIN':
      return 'Admin';
    case 'ACCOUNTANT':
      return 'Accountant';
    case 'WAREHOUSE_MANAGER':
      return 'Warehouse Manager';
    case 'SALES_REPRESENTATIVE':
      return 'Sales Representative';
  }
}
