'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  Store,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { BizFlowMark } from '@/components/shared/BizFlowMark';
import { useToast } from '@/components/shared/ToastProvider';
import { getRoleDisplayName, hasRolePermission } from '@/lib/permissions/rbac';
import { cn } from '@/lib/utils/cn';
import type { Organization, OrgMembershipSummary, PermissionCode, RoleCode } from '@/types/database';

interface NavSubItem {
  label: string;
  href: string;
  permission?: PermissionCode;
}

interface NavGroupItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionCode;
  comingSoon?: boolean;
  children?: NavSubItem[];
}

const WORKSPACE_NAV: NavGroupItem[] = [
  {
    label: 'Overview',
    href: '/overview',
    icon: LayoutDashboard,
    permission: 'dashboard:view',
  },
  {
    label: 'Sales',
    href: '/sales/orders',
    icon: Receipt,
    permission: 'sales:view',
    children: [
      { label: 'Orders', href: '/sales/orders' },
      { label: 'Invoices', href: '/sales/invoices' },
      { label: 'Deliveries', href: '/sales/deliveries' },
      { label: 'Sales Returns', href: '/sales/returns' },
    ],
  },
  {
    label: 'Purchases',
    href: '/purchases/orders',
    icon: ShoppingBag,
    permission: 'purchases:view',
    children: [
      { label: 'Purchase Orders', href: '/purchases/orders' },
      { label: 'Goods Received', href: '/purchases/receipts' },
      { label: 'Purchase Invoices', href: '/purchases/invoices' },
      { label: 'Purchase Returns', href: '/purchases/returns' },
    ],
  },
  {
    label: 'Inventory',
    href: '/inventory/stock',
    icon: Boxes,
    permission: 'inventory:view',
    children: [
      { label: 'Products', href: '/inventory/products' },
      { label: 'Stock Overview', href: '/inventory/stock' },
      { label: 'Stock Movements', href: '/inventory/movements' },
      { label: 'Batches & Expiry', href: '/inventory/batches' },
      { label: 'Warehouses', href: '/inventory/warehouses' },
    ],
  },
  {
    label: 'Customers',
    href: '/customers',
    icon: Store,
    permission: 'customers:view',
    children: [
      { label: 'Customer Directory', href: '/customers' },
      { label: 'Credit & Receivables', href: '/customers/credit' },
    ],
  },
  {
    label: 'Suppliers',
    href: '/suppliers',
    icon: Truck,
    permission: 'suppliers:view',
    children: [
      { label: 'Supplier Directory', href: '/suppliers' },
      { label: 'Payables', href: '/suppliers/payables' },
    ],
  },
  {
    label: 'Collections & Payments',
    href: '/collections',
    icon: CreditCard,
    permission: 'collections:view',
  },
];

const INSIGHTS_NAV: NavGroupItem[] = [
  {
    label: 'Reports',
    href: '/reports',
    icon: BarChart3,
    permission: 'reports:view',
  },
];

const ADMIN_NAV: NavGroupItem[] = [
  {
    label: 'Team & Access',
    href: '/team',
    icon: Users,
    permission: 'team:manage',
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: Settings,
    permission: 'settings:manage',
  },
];

interface AppShellProps {
  children: React.ReactNode;
  organization: Organization;
  memberships: OrgMembershipSummary[];
  roleCode: RoleCode;
  userEmail: string;
  userFullName: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BF';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
}

export function AppShell({
  children,
  organization,
  memberships,
  roleCode,
  userEmail,
  userFullName,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const activePath = pendingHref ?? pathname;
  const isNavigating = pendingHref !== null && pendingHref !== pathname;

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    Sales: activePath.startsWith('/sales'),
    Purchases: activePath.startsWith('/purchases'),
    Inventory: activePath.startsWith('/inventory'),
    Customers: activePath.startsWith('/customers'),
    Suppliers: activePath.startsWith('/suppliers'),
  });

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    setExpandedGroups((prev) => ({
      ...prev,
      Sales: prev.Sales || activePath.startsWith('/sales'),
      Purchases: prev.Purchases || activePath.startsWith('/purchases'),
      Inventory: prev.Inventory || activePath.startsWith('/inventory'),
      Customers: prev.Customers || activePath.startsWith('/customers'),
      Suppliers: prev.Suppliers || activePath.startsWith('/suppliers'),
    }));
  }, [activePath]);

  const handleNavClick = (href: string, groupLabel?: string) => {
    if (href !== pathname) {
      setPendingHref(href);
    }
    if (groupLabel) {
      setExpandedGroups((prev) => ({ ...prev, [groupLabel]: true }));
    }
    setMobileOpen(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOrgMenuOpen(false);
        setProfileMenuOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSwitchOrganization = async (orgId: string) => {
    if (orgId === organization.id) {
      setOrgMenuOpen(false);
      return;
    }
    setSwitchingOrgId(orgId);
    try {
      const res = await fetch('/api/org/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: orgId }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? 'Failed to switch organization');
      }
      setOrgMenuOpen(false);
      showToast('Switched active organization', 'success');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Switch failed', 'error');
    } finally {
      setSwitchingOrgId(null);
    }
  };

  const handleSignOut = async () => {
    await fetch('/api/auth/signout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  const renderNavSection = (title: string, items: NavGroupItem[]) => {
    const visibleItems = items.filter(
      (item) => !item.permission || hasRolePermission(roleCode, item.permission),
    );
    if (visibleItems.length === 0) return null;

    return (
      <div className="flex flex-col gap-0.5">
        {!collapsed && (
          <span className="px-2.5 py-1 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
            {title}
          </span>
        )}
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isGroupActive =
            activePath === item.href ||
            item.children?.some((child) => activePath === child.href) ||
            false;
          const isExpanded = expandedGroups[item.label] ?? isGroupActive;

          return (
            <div key={item.label} className="flex flex-col">
              <div className="flex items-center">
                {item.comingSoon ? (
                  <div
                    aria-disabled="true"
                    title={`${item.label} module is scheduled in upcoming release`}
                    className="flex-1 flex items-center justify-between gap-2 px-2.5 py-2 rounded text-[13px] font-medium text-muted-text cursor-not-allowed min-w-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-[17px] h-[17px] shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>
                    {!collapsed && (
                      <span className="px-1.5 py-0.5 rounded bg-surface-subtle border border-outline text-[10px] font-medium text-secondary-text shrink-0">
                        Soon
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <Link
                      href={item.href}
                      prefetch={true}
                      onClick={() => handleNavClick(item.href, item.children ? item.label : undefined)}
                      className={cn(
                        'flex-1 flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium transition-colors duration-75 min-w-0',
                        isGroupActive
                          ? 'bg-surface-subtle border border-outline text-on-surface'
                          : 'border border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle',
                      )}
                    >
                      <Icon className="w-[17px] h-[17px] shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                    {!collapsed && item.children && (
                      <button
                        type="button"
                        aria-label={`Toggle ${item.label} submenu`}
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [item.label]: !isExpanded,
                          }))
                        }
                        className="p-1.5 text-on-surface-variant hover:text-on-surface rounded"
                      >
                        <ChevronRight
                          className={cn(
                            'w-3.5 h-3.5 transition-transform duration-100',
                            isExpanded && 'rotate-90',
                          )}
                        />
                      </button>
                    )}
                  </>
                )}
              </div>

              {!collapsed && !item.comingSoon && item.children && isExpanded && (
                <div className="ml-6 mt-0.5 pl-2.5 border-l border-outline flex flex-col gap-0.5">
                  {item.children.map((sub) => {
                    const isSubActive = activePath === sub.href;
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        prefetch={true}
                        onClick={() => handleNavClick(sub.href, item.label)}
                        className={cn(
                          'px-2 py-1.5 rounded text-[12px] font-medium transition-colors duration-75',
                          isSubActive
                            ? 'bg-surface-subtle text-on-surface font-semibold'
                            : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle',
                        )}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const currentPageLabel = (() => {
    for (const group of [...WORKSPACE_NAV, ...INSIGHTS_NAV, ...ADMIN_NAV]) {
      if (activePath === group.href) return group.label;
      const sub = group.children?.find((c) => c.href === activePath);
      if (sub) return `${group.label} / ${sub.label}`;
    }
    if (activePath.startsWith('/sales/invoices/')) return 'Sales / Invoice Detail';
    if (activePath.startsWith('/customers/')) return 'Customers / Customer Ledger';
    if (activePath.startsWith('/suppliers/')) return 'Suppliers / Supplier Ledger';
    if (activePath.startsWith('/inventory/products/')) return 'Inventory / Product Detail';
    return 'Workspace';
  })();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface-subtle text-on-surface">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-primary/30 z-40 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 bg-surface border-r border-outline flex flex-col justify-between transition-all duration-200 lg:static shrink-0',
          collapsed ? 'w-16' : 'w-60',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-16 px-4 flex items-center justify-between border-b border-outline shrink-0">
            <Link href="/overview" className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
                <BizFlowMark size={16} />
              </div>
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="text-[15px] font-semibold tracking-tight text-on-surface leading-tight">
                    BizFlow
                  </span>
                  <span className="text-[11px] font-medium text-on-surface-variant leading-tight">
                    Distribution OS
                  </span>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 flex flex-col gap-5 overflow-y-auto flex-1">
            {renderNavSection('Workspace', WORKSPACE_NAV)}
            {renderNavSection('Insights', INSIGHTS_NAV)}
            {renderNavSection('Administration', ADMIN_NAV)}
          </nav>
        </div>

        {/* Bottom Organization Switcher */}
        <div className="relative p-3 border-t border-outline shrink-0">
          <button
            type="button"
            onClick={() => setOrgMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={orgMenuOpen}
            className="w-full flex items-center justify-between gap-2.5 p-2 rounded hover:bg-surface-subtle transition-colors text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shrink-0 text-[12px] font-semibold">
                {getInitials(organization.name)}
              </div>
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="text-[13px] font-medium text-on-surface truncate leading-tight">
                    {organization.name}
                  </span>
                  <span className="text-[11px] font-medium text-on-surface-variant truncate leading-tight">
                    {getRoleDisplayName(roleCode)}
                  </span>
                </div>
              )}
            </div>
            {!collapsed && (
              <ChevronsUpDown className="w-4 h-4 text-on-surface-variant shrink-0" />
            )}
          </button>

          {orgMenuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-3 right-3 mb-2 p-1.5 bg-surface border border-outline rounded-md shadow-sm z-50 flex flex-col gap-0.5"
            >
              <span className="px-2.5 py-1 text-[11px] font-medium text-on-surface-variant uppercase tracking-wider">
                Switch organization
              </span>
              {memberships.map((m) => (
                <button
                  key={m.organizationId}
                  type="button"
                  role="menuitem"
                  disabled={switchingOrgId === m.organizationId}
                  onClick={() => handleSwitchOrganization(m.organizationId)}
                  className={cn(
                    'flex items-center justify-between px-2.5 py-2 rounded-sm text-left transition-colors',
                    m.organizationId === organization.id
                      ? 'bg-surface-subtle'
                      : 'hover:bg-surface-subtle',
                  )}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-medium text-on-surface truncate">
                      {m.organizationName}
                    </span>
                    <span className="text-[11px] text-on-surface-variant truncate">
                      {m.city || 'Bangladesh'} · {m.roleName}
                    </span>
                  </div>
                  {m.organizationId === organization.id && (
                    <Check className="w-4 h-4 text-on-surface shrink-0" />
                  )}
                </button>
              ))}
              <Link
                href="/onboarding?new=1"
                onClick={() => setOrgMenuOpen(false)}
                className="mt-1 pt-1.5 border-t border-outline flex items-center gap-2 px-2.5 py-1.5 text-[12px] font-medium text-on-surface hover:bg-surface-subtle rounded-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create organization</span>
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="h-16 bg-surface border-b border-outline px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          {isNavigating && (
            <div
              aria-hidden="true"
              className="absolute bottom-0 left-0 right-0 h-[2px] bg-surface-subtle overflow-hidden"
            >
              <div className="h-full w-1/3 bg-primary animate-pulse" />
            </div>
          )}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-outline bg-surface text-on-surface hover:bg-surface-subtle"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0">
              <ol className="flex items-center gap-2 min-w-0">
                <li className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-subtle border border-outline">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                  <span className="text-[11px] font-medium text-on-surface truncate max-w-[140px]">
                    {organization.city || organization.name}
                  </span>
                </li>
                <li className="hidden md:inline text-on-surface-variant text-[12px]">/</li>
                <li aria-current="page" className="truncate">
                  <span className="text-[13px] font-semibold text-on-surface">
                    {currentPageLabel}
                  </span>
                </li>
              </ol>
            </nav>
          </div>

          <div className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((p) => !p)}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              className="flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded border border-outline bg-surface hover:bg-surface-subtle transition-colors"
            >
              <span className="w-6 h-6 rounded-full bg-surface-subtle border border-outline flex items-center justify-center text-[11px] font-medium text-on-surface">
                {getInitials(userFullName || userEmail)}
              </span>
              <span className="hidden sm:inline text-[13px] font-medium text-on-surface max-w-[140px] truncate">
                {userFullName || userEmail}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>

            {profileMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-64 bg-surface border border-outline rounded-md shadow-sm z-50 overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-outline">
                  <p className="text-[13px] font-medium text-on-surface truncate">
                    {userFullName || 'Authenticated User'}
                  </p>
                  <p className="text-[12px] text-on-surface-variant truncate">{userEmail}</p>
                  <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-surface-subtle border border-outline text-[11px] font-medium text-on-surface">
                    {getRoleDisplayName(roleCode)}
                  </span>
                </div>
                <div className="p-1.5 flex flex-col gap-0.5">
                  <Link
                    href="/settings"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-sm text-[13px] text-on-surface hover:bg-surface-subtle"
                  >
                    <Settings className="w-4 h-4 text-on-surface-variant" />
                    <span>Organization settings</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-sm text-[13px] text-error hover:bg-error-container text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10">
          <div className="max-w-[1280px] mx-auto">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-surface border-t border-outline flex items-center justify-around px-2 z-30"
      >
        <Link
          href="/overview"
          prefetch={true}
          onClick={() => handleNavClick('/overview')}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1',
            activePath === '/overview' ? 'text-on-surface' : 'text-on-surface-variant',
          )}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[11px] font-medium">Overview</span>
        </Link>
        <Link
          href="/sales/orders"
          prefetch={true}
          onClick={() => handleNavClick('/sales/orders', 'Sales')}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1',
            activePath.startsWith('/sales') ? 'text-on-surface' : 'text-on-surface-variant',
          )}
        >
          <Receipt className="w-5 h-5" />
          <span className="text-[11px] font-medium">Sales</span>
        </Link>
        <Link
          href="/inventory/stock"
          prefetch={true}
          onClick={() => handleNavClick('/inventory/stock', 'Inventory')}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1',
            activePath.startsWith('/inventory') ? 'text-on-surface' : 'text-on-surface-variant',
          )}
        >
          <PackageCheck className="w-5 h-5" />
          <span className="text-[11px] font-medium">Inventory</span>
        </Link>
        <Link
          href="/collections"
          prefetch={true}
          onClick={() => handleNavClick('/collections')}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 min-w-[64px] py-1',
            activePath.startsWith('/collections') ? 'text-on-surface' : 'text-on-surface-variant',
          )}
        >
          <CreditCard className="w-5 h-5" />
          <span className="text-[11px] font-medium">Collections</span>
        </Link>
      </nav>
    </div>
  );
}
