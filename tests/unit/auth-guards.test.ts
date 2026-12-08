import { describe, expect, it, vi } from 'vitest';
import { AuthorizationError } from '@/lib/auth/context';
import { updateMembership } from '@/services/organization.service';

describe('Server-side authorization guards', () => {
  it('denies non-OWNER from modifying an OWNER membership', async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: {
            id: 'mem-1',
            user_id: 'owner-user',
            role_id: 'role-owner',
            status: 'ACTIVE',
            roles: { code: 'OWNER' },
          },
          error: null,
        }),
      }),
    };

    await expect(
      updateMembership(
        fakeSupabase as never,
        'org-1',
        'admin-user',
        'ADMIN',
        'mem-1',
        { status: 'SUSPENDED' },
      ),
    ).rejects.toThrow(AuthorizationError);
  });

  it('denies non-OWNER from promoting a member to OWNER', async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: {
            id: 'mem-2',
            user_id: 'staff-user',
            role_id: 'role-acc',
            status: 'ACTIVE',
            roles: { code: 'ACCOUNTANT' },
          },
          error: null,
        }),
      }),
    };

    await expect(
      updateMembership(
        fakeSupabase as never,
        'org-1',
        'admin-user',
        'ADMIN',
        'mem-2',
        { roleCode: 'OWNER' },
      ),
    ).rejects.toThrow('Only an Owner can assign the Owner role');
  });

  it('prevents an actor from suspending their own membership', async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: {
            id: 'mem-self',
            user_id: 'owner-user',
            role_id: 'role-owner',
            status: 'ACTIVE',
            roles: { code: 'OWNER' },
          },
          error: null,
        }),
      }),
    };

    await expect(
      updateMembership(
        fakeSupabase as never,
        'org-1',
        'owner-user',
        'OWNER',
        'mem-self',
        { status: 'SUSPENDED' },
      ),
    ).rejects.toThrow('You cannot suspend your own membership');
  });
});
