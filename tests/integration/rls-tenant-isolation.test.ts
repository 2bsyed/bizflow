import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const userAEmail = process.env.BIZFLOW_TEST_USER_A_EMAIL;
const userAPassword = process.env.BIZFLOW_TEST_USER_A_PASSWORD;
const userBEmail = process.env.BIZFLOW_TEST_USER_B_EMAIL;
const userBPassword = process.env.BIZFLOW_TEST_USER_B_PASSWORD;
const userCEmail = process.env.BIZFLOW_TEST_USER_C_EMAIL;
const userCPassword = process.env.BIZFLOW_TEST_USER_C_PASSWORD;

const hasLiveTestEnv = Boolean(
  url && anonKey && userAEmail && userAPassword && userBEmail && userBPassword,
);

describe.skipIf(!hasLiveTestEnv)('Live PostgreSQL RLS Cross-Tenant Isolation', () => {
  it('enforces strict read, write, update, delete, and RPC isolation between Org A and Org B', async () => {
    const clientA = createClient(url!, anonKey!, { auth: { persistSession: false } });
    const clientB = createClient(url!, anonKey!, { auth: { persistSession: false } });

    const signInA = await clientA.auth.signInWithPassword({
      email: userAEmail!,
      password: userAPassword!,
    });
    expect(signInA.error).toBeNull();
    expect(signInA.data.user).toBeTruthy();

    const signInB = await clientB.auth.signInWithPassword({
      email: userBEmail!,
      password: userBPassword!,
    });
    expect(signInB.error).toBeNull();
    expect(signInB.data.user).toBeTruthy();

    const suffix = Date.now();
    const orgARes = await clientA.rpc('create_organization_with_owner', {
      p_name: `Tenant Alpha ${suffix}`,
      p_slug: `tenant-alpha-${suffix}`,
      p_city: 'Dhaka',
    });
    expect(orgARes.error).toBeNull();
    const orgAId = orgARes.data as string;

    const orgBRes = await clientB.rpc('create_organization_with_owner', {
      p_name: `Tenant Beta ${suffix}`,
      p_slug: `tenant-beta-${suffix}`,
      p_city: 'Chattogram',
    });
    expect(orgBRes.error).toBeNull();
    const orgBId = orgBRes.data as string;

    // Seed records inside Org A as User A and Org B as User B
    const custARes = await clientA
      .from('customers')
      .insert({
        organization_id: orgAId,
        code: `CUST-A-${suffix}`,
        name: 'Alpha Retailer',
        credit_limit: 50000,
      })
      .select('id')
      .single();
    expect(custARes.error).toBeNull();
    const custAId = custARes.data!.id as string;

    const custBRes = await clientB
      .from('customers')
      .insert({
        organization_id: orgBId,
        code: `CUST-B-${suffix}`,
        name: 'Beta Retailer',
        credit_limit: 75000,
      })
      .select('id')
      .single();
    expect(custBRes.error).toBeNull();
    const custBId = custBRes.data!.id as string;

    // 1. Cross-tenant READ attempts by User A against Org B
    const crossReadOrg = await clientA.from('organizations').select('id').eq('id', orgBId);
    expect(crossReadOrg.data).toEqual([]);

    const crossReadCustomers = await clientA
      .from('customers')
      .select('id, name')
      .eq('organization_id', orgBId);
    expect(crossReadCustomers.data).toEqual([]);

    const crossReadWarehouses = await clientA
      .from('warehouses')
      .select('id')
      .eq('organization_id', orgBId);
    expect(crossReadWarehouses.data).toEqual([]);

    const crossReadMembers = await clientA
      .from('memberships')
      .select('id')
      .eq('organization_id', orgBId);
    expect(crossReadMembers.data).toEqual([]);

    // 2. Cross-tenant WRITE attempts by User A into Org B
    const crossWriteCustomer = await clientA.from('customers').insert({
      organization_id: orgBId,
      code: `HACK-${suffix}`,
      name: 'Unauthorized Inject',
    });
    expect(crossWriteCustomer.error).not.toBeNull();

    const crossWriteWarehouse = await clientA.from('warehouses').insert({
      organization_id: orgBId,
      code: `WH-HACK-${suffix}`,
      name: 'Rogue Warehouse',
    });
    expect(crossWriteWarehouse.error).not.toBeNull();

    const crossWriteInvite = await clientA.from('invitations').insert({
      organization_id: orgBId,
      email: 'attacker@example.com',
      role_id: (await clientA.from('roles').select('id').eq('code', 'ADMIN').single()).data!.id,
      invited_by: signInA.data.user!.id,
    });
    expect(crossWriteInvite.error).not.toBeNull();

    // 3. Cross-tenant UPDATE attempts by User A on Org B rows
    const crossUpdateOrg = await clientA
      .from('organizations')
      .update({ name: 'Hijacked Org B' })
      .eq('id', orgBId)
      .select('id');
    expect(crossUpdateOrg.data).toEqual([]);

    const crossUpdateCustomer = await clientA
      .from('customers')
      .update({ name: 'Hijacked Customer', credit_limit: 999999 })
      .eq('id', custBId)
      .select('id');
    expect(crossUpdateCustomer.data).toEqual([]);

    // 4. Cross-tenant DELETE attempts by User A on Org B rows
    const crossDeleteCustomer = await clientA
      .from('customers')
      .delete()
      .eq('id', custBId)
      .select('id');
    expect(crossDeleteCustomer.data).toEqual([]);

    const crossDeleteMember = await clientA
      .from('memberships')
      .delete()
      .eq('organization_id', orgBId)
      .select('id');
    expect(crossDeleteMember.data).toEqual([]);

    // 5. Cross-tenant RPC attempt
    const crossRpc = await clientA.rpc('next_document_number', {
      p_org_id: orgBId,
      p_doc_type: 'SALES_INVOICE',
      p_prefix: 'INV',
    });
    expect(crossRpc.error).not.toBeNull();

    // 6. Verify Org B data remains completely untouched when read by User B
    const verifyCustB = await clientB
      .from('customers')
      .select('id, name, credit_limit')
      .eq('id', custBId)
      .single();
    expect(verifyCustB.error).toBeNull();
    expect(verifyCustB.data?.name).toBe('Beta Retailer');
    expect(Number(verifyCustB.data?.credit_limit)).toBe(75000);

    // 7. Verify User B cannot read User A's customer either
    const crossReadA = await clientB.from('customers').select('id').eq('id', custAId);
    expect(crossReadA.data).toEqual([]);

    // 8. Verify invitation acceptance & intra-org RBAC restrictions (if User C provided)
    if (userCEmail && userCPassword) {
      const clientC = createClient(url!, anonKey!, { auth: { persistSession: false } });
      const signInC = await clientC.auth.signInWithPassword({
        email: userCEmail,
        password: userCPassword,
      });
      expect(signInC.error).toBeNull();

      const salesRoleRes = await clientA
        .from('roles')
        .select('id')
        .eq('code', 'SALES_REPRESENTATIVE')
        .single();
      expect(salesRoleRes.error).toBeNull();

      const inviteRes = await clientA
        .from('invitations')
        .insert({
          organization_id: orgAId,
          email: userCEmail,
          role_id: salesRoleRes.data!.id,
          invited_by: signInA.data.user!.id,
        })
        .select('token')
        .single();
      expect(inviteRes.error).toBeNull();

      // User B (wrong email & different tenant) must NOT be able to accept User C's invitation
      const hijackInvite = await clientB.rpc('accept_organization_invitation', {
        p_token: inviteRes.data!.token,
      });
      expect(hijackInvite.error).not.toBeNull();

      // User C accepts the invitation and joins Org A as SALES_REPRESENTATIVE
      const acceptRes = await clientC.rpc('accept_organization_invitation', {
        p_token: inviteRes.data!.token,
      });
      expect(acceptRes.error).toBeNull();
      expect(acceptRes.data).toBe(orgAId);

      // SALES_REPRESENTATIVE can read Org A customers
      const repReadCust = await clientC.from('customers').select('id').eq('id', custAId);
      expect(repReadCust.data?.length).toBe(1);

      // SALES_REPRESENTATIVE is DENIED modifying Org A settings, creating suppliers, or inviting members
      const repUpdateOrg = await clientC
        .from('organizations')
        .update({ name: 'Rep Hijacked' })
        .eq('id', orgAId)
        .select('id');
      expect(repUpdateOrg.data).toEqual([]);

      const repCreateSupplier = await clientC.from('suppliers').insert({
        organization_id: orgAId,
        code: `SUP-DENY-${suffix}`,
        name: 'Unauthorized Supplier',
      });
      expect(repCreateSupplier.error).not.toBeNull();

      const repInvite = await clientC.from('invitations').insert({
        organization_id: orgAId,
        email: 'someone@rahmandist.com',
        role_id: salesRoleRes.data!.id,
        invited_by: signInC.data.user!.id,
      });
      expect(repInvite.error).not.toBeNull();
    }
  }, 30000);
});
