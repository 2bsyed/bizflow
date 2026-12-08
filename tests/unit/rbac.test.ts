import { describe, expect, it } from 'vitest';
import { getRoleDisplayName, hasRolePermission } from '@/lib/permissions/rbac';

describe('RBAC permissions matrix', () => {
  it('grants OWNER all permissions', () => {
    expect(hasRolePermission('OWNER', 'team:manage')).toBe(true);
    expect(hasRolePermission('OWNER', 'settings:manage')).toBe(true);
    expect(hasRolePermission('OWNER', 'inventory:override_negative')).toBe(true);
    expect(hasRolePermission('OWNER', 'payments:manage')).toBe(true);
  });

  it('restricts ADMIN from overriding negative stock', () => {
    expect(hasRolePermission('ADMIN', 'team:manage')).toBe(true);
    expect(hasRolePermission('ADMIN', 'settings:manage')).toBe(true);
    expect(hasRolePermission('ADMIN', 'inventory:override_negative')).toBe(false);
  });

  it('scopes ACCOUNTANT to finance and reports, denying team/settings/dispatch', () => {
    expect(hasRolePermission('ACCOUNTANT', 'collections:record')).toBe(true);
    expect(hasRolePermission('ACCOUNTANT', 'payments:manage')).toBe(true);
    expect(hasRolePermission('ACCOUNTANT', 'cash:manage')).toBe(true);
    expect(hasRolePermission('ACCOUNTANT', 'reports:view')).toBe(true);
    expect(hasRolePermission('ACCOUNTANT', 'team:manage')).toBe(false);
    expect(hasRolePermission('ACCOUNTANT', 'settings:manage')).toBe(false);
    expect(hasRolePermission('ACCOUNTANT', 'inventory:dispatch')).toBe(false);
  });

  it('scopes WAREHOUSE_MANAGER to inventory and receiving/dispatch only', () => {
    expect(hasRolePermission('WAREHOUSE_MANAGER', 'inventory:receive')).toBe(true);
    expect(hasRolePermission('WAREHOUSE_MANAGER', 'inventory:dispatch')).toBe(true);
    expect(hasRolePermission('WAREHOUSE_MANAGER', 'inventory:adjust')).toBe(true);
    expect(hasRolePermission('WAREHOUSE_MANAGER', 'collections:record')).toBe(false);
    expect(hasRolePermission('WAREHOUSE_MANAGER', 'reports:view')).toBe(false);
  });

  it('scopes SALES_REPRESENTATIVE to sales and collections only', () => {
    expect(hasRolePermission('SALES_REPRESENTATIVE', 'sales:manage')).toBe(true);
    expect(hasRolePermission('SALES_REPRESENTATIVE', 'collections:record')).toBe(true);
    expect(hasRolePermission('SALES_REPRESENTATIVE', 'purchases:manage')).toBe(false);
    expect(hasRolePermission('SALES_REPRESENTATIVE', 'cash:manage')).toBe(false);
    expect(hasRolePermission('SALES_REPRESENTATIVE', 'team:manage')).toBe(false);
  });

  it('returns readable display names for all roles', () => {
    expect(getRoleDisplayName('OWNER')).toBe('Owner');
    expect(getRoleDisplayName('WAREHOUSE_MANAGER')).toBe('Warehouse Manager');
    expect(getRoleDisplayName('SALES_REPRESENTATIVE')).toBe('Sales Representative');
  });
});
