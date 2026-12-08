import { AppShell } from '@/components/layout/AppShell';
import { requirePageOrgContext } from '@/lib/auth/context';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requirePageOrgContext();

  return (
    <AppShell
      organization={ctx.organization}
      memberships={ctx.memberships}
      roleCode={ctx.roleCode}
      userEmail={ctx.user.email}
      userFullName={ctx.profile?.full_name || ctx.user.email}
    >
      {children}
    </AppShell>
  );
}
