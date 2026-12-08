'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Loader2, MailPlus, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
import { useToast } from '@/components/shared/ToastProvider';
import { ALL_PERMISSIONS, ROLE_PERMISSION_MATRIX, getRoleDisplayName } from '@/lib/permissions/rbac';
import { formatDate } from '@/lib/utils/format';
import type { InvitationRow, RoleCode, TeamMemberRow } from '@/types/database';

interface TeamClientProps {
  organizationId: string;
  actorUserId: string;
  actorRole: RoleCode;
  initialMembers: TeamMemberRow[];
  initialInvitations: InvitationRow[];
}

export function TeamClient({
  actorUserId,
  actorRole,
  initialMembers,
  initialInvitations,
}: TeamClientProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [members, setMembers] = useState(initialMembers);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<RoleCode, 'OWNER'>>('SALES_REPRESENTATIVE');
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedMatrixRole, setSelectedMatrixRole] = useState<RoleCode>('ACCOUNTANT');

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingInvite(true);
    try {
      const res = await fetch('/api/team/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail, roleCode: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to create invitation');
      }

      const newInvite: InvitationRow = {
        id: data.invitation.id,
        organization_id: '',
        email: data.invitation.email,
        role_id: '',
        role_code: inviteRole,
        role_name: getRoleDisplayName(inviteRole),
        token: data.invitation.token,
        status: data.invitation.status,
        expires_at: data.invitation.expires_at,
        created_at: new Date().toISOString(),
      };
      setInvitations((prev) => [newInvite, ...prev]);
      setInviteEmail('');
      showToast(`Invitation created for ${newInvite.email}`, 'success');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Invitation failed', 'error');
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleUpdateMember = async (
    membershipId: string,
    payload: { roleCode?: RoleCode; status?: 'ACTIVE' | 'SUSPENDED' },
  ) => {
    setBusyId(membershipId);
    try {
      const res = await fetch(`/api/team/members/${membershipId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to update membership');
      }

      setMembers((prev) =>
        prev.map((m) =>
          m.id === membershipId
            ? {
                ...m,
                role_code: payload.roleCode ?? m.role_code,
                role_name: payload.roleCode ? getRoleDisplayName(payload.roleCode) : m.role_name,
                status: payload.status ?? m.status,
              }
            : m,
        ),
      );
      showToast('Member access updated', 'success');
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setBusyId(invitationId);
    try {
      const res = await fetch(`/api/team/invitations/${invitationId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to revoke invitation');
      }
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === invitationId ? { ...inv, status: 'REVOKED' } : inv)),
      );
      showToast('Invitation revoked', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Revoke failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const copyInviteLink = async (token: string) => {
    const url = `${window.location.origin}/invite/${token}`;
    await navigator.clipboard.writeText(url);
    showToast('Invitation link copied to clipboard', 'success');
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight text-on-surface">
          Team &amp; Access
        </h1>
        <p className="text-[13px] text-secondary-text mt-1">
          Manage organization memberships, invitations, and role-based permissions.
        </p>
      </div>

      {/* Invite Member Form */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-outline">
          <h2 className="text-[15px] font-semibold text-on-surface">Invite team member</h2>
          <p className="text-[13px] text-secondary-text">
            Generate a scoped invitation link bound to the recipient&apos;s email address.
          </p>
        </div>
        <form onSubmit={handleInvite} className="p-6 flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1 w-full flex flex-col gap-1.5">
            <label htmlFor="invite-email" className="text-[12px] font-medium text-on-surface">
              Recipient email
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="nusrat@rahmandist.bd"
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface placeholder:text-muted-text focus:border-primary focus:outline-none"
            />
          </div>
          <div className="w-full sm:w-56 flex flex-col gap-1.5">
            <label htmlFor="invite-role" className="text-[12px] font-medium text-on-surface">
              Assigned role
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<RoleCode, 'OWNER'>)}
              className="h-9 px-3 rounded border border-outline bg-surface text-[13px] text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="ADMIN">Admin</option>
              <option value="ACCOUNTANT">Accountant</option>
              <option value="WAREHOUSE_MANAGER">Warehouse Manager</option>
              <option value="SALES_REPRESENTATIVE">Sales Representative</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={submittingInvite}
            className="h-9 px-4 rounded bg-primary hover:bg-secondary text-on-primary text-[13px] font-medium inline-flex items-center justify-center gap-2 shrink-0 w-full sm:w-auto disabled:opacity-60"
          >
            {submittingInvite ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <MailPlus className="w-4 h-4" />
            )}
            <span>Send invitation</span>
          </button>
        </form>
      </section>

      {/* Members Table */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-outline flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-on-surface">Organization members</h2>
            <p className="text-[13px] text-secondary-text">
              {members.length} member(s) in this distributor workspace.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-outline">
              <tr>
                <th className="px-5 py-2.5 text-[12px] font-medium text-secondary-text">Name</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Email</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Role</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Joined</th>
                <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Status</th>
                <th className="px-5 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {members.map((member) => {
                const isSelf = member.user_id === actorUserId;
                const lockedOwner = member.role_code === 'OWNER' && actorRole !== 'OWNER';

                return (
                  <tr key={member.id} className="hover:bg-surface-subtle/50">
                    <td className="px-5 py-3 text-[13px] font-medium text-on-surface">
                      {member.full_name}
                      {isSelf && (
                        <span className="ml-2 text-[11px] font-normal text-secondary-text">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[13px] text-secondary-text">{member.email}</td>
                    <td className="px-3 py-3">
                      <select
                        aria-label={`Role for ${member.full_name}`}
                        disabled={lockedOwner || busyId === member.id}
                        value={member.role_code}
                        onChange={(e) =>
                          handleUpdateMember(member.id, {
                            roleCode: e.target.value as RoleCode,
                          })
                        }
                        className="h-8 px-2.5 rounded border border-outline bg-surface text-[12px] font-medium text-on-surface disabled:opacity-60"
                      >
                        {actorRole === 'OWNER' && <option value="OWNER">Owner</option>}
                        <option value="ADMIN">Admin</option>
                        <option value="ACCOUNTANT">Accountant</option>
                        <option value="WAREHOUSE_MANAGER">Warehouse Manager</option>
                        <option value="SALES_REPRESENTATIVE">Sales Representative</option>
                      </select>
                    </td>
                    <td className="px-3 py-3 text-[13px] text-secondary-text tabular-nums">
                      {formatDate(member.joined_at)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          member.status === 'ACTIVE'
                            ? 'px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium'
                            : 'px-2 py-0.5 rounded-full bg-error-container text-on-error-container text-[11px] font-medium'
                        }
                      >
                        {member.status === 'ACTIVE' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {!isSelf && !lockedOwner && (
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() =>
                            handleUpdateMember(member.id, {
                              status: member.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                            })
                          }
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-on-surface-variant hover:text-on-surface disabled:opacity-50"
                        >
                          {member.status === 'ACTIVE' ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-error" />
                              <span className="text-error">Suspend</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-success" />
                              <span className="text-success">Reactivate</span>
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invitations Table */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-outline">
          <h2 className="text-[15px] font-semibold text-on-surface">Invitations</h2>
          <p className="text-[13px] text-secondary-text">
            Pending and historical invitations for this organization.
          </p>
        </div>
        {invitations.length === 0 ? (
          <div className="p-6 text-[13px] text-secondary-text">
            No invitations created yet for this organization.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-outline">
                <tr>
                  <th className="px-5 py-2.5 text-[12px] font-medium text-secondary-text">Email</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Role</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">Status</th>
                  <th className="px-3 py-2.5 text-[12px] font-medium text-secondary-text">
                    Expires
                  </th>
                  <th className="px-5 py-2.5 text-right text-[12px] font-medium text-secondary-text">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-5 py-3 text-[13px] text-on-surface">{inv.email}</td>
                    <td className="px-3 py-3 text-[12px] font-medium text-on-surface">
                      {inv.role_name}
                    </td>
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-surface-subtle border border-outline text-[11px] font-medium text-on-surface">
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[13px] text-secondary-text tabular-nums">
                      {formatDate(inv.expires_at)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {inv.status === 'PENDING' && (
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => copyInviteLink(inv.token)}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-on-surface hover:underline"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy link</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-error hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Role Permissions Inspector */}
      <section className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-on-surface" />
            <div>
              <h2 className="text-[15px] font-semibold text-on-surface">
                Role permissions matrix
              </h2>
              <p className="text-[13px] text-secondary-text">
                Enforced on both server endpoints and PostgreSQL RLS policies.
              </p>
            </div>
          </div>
          <select
            aria-label="Inspect role permissions"
            value={selectedMatrixRole}
            onChange={(e) => setSelectedMatrixRole(e.target.value as RoleCode)}
            className="h-9 px-3 rounded border border-outline bg-surface text-[13px] font-medium text-on-surface"
          >
            <option value="OWNER">Owner</option>
            <option value="ADMIN">Admin</option>
            <option value="ACCOUNTANT">Accountant</option>
            <option value="WAREHOUSE_MANAGER">Warehouse Manager</option>
            <option value="SALES_REPRESENTATIVE">Sales Representative</option>
          </select>
        </div>
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ALL_PERMISSIONS.map((perm) => {
            const granted = ROLE_PERMISSION_MATRIX[selectedMatrixRole].includes(perm);
            return (
              <div
                key={perm}
                className="flex items-center justify-between px-3 py-2 rounded border border-outline bg-surface-subtle/40"
              >
                <span className="font-mono text-[12px] text-on-surface">{perm}</span>
                <span
                  className={
                    granted
                      ? 'px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium'
                      : 'px-2 py-0.5 rounded-full bg-surface-subtle text-secondary-text text-[11px] font-medium'
                  }
                >
                  {granted ? 'Allowed' : 'Denied'}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
