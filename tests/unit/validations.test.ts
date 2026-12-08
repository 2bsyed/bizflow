import { describe, expect, it } from 'vitest';
import {
  createOrganizationSchema,
  inviteMemberSchema,
  registerSchema,
  resetPasswordSchema,
} from '@/lib/validations/auth';

describe('Auth & Organization Validation Schemas', () => {
  it('validates registration fields', () => {
    expect(
      registerSchema.safeParse({
        fullName: 'Arifur Rahman',
        email: 'arifur@rahmandist.bd',
        phone: '+8801711000000',
        password: 'StrongPassword123',
      }).success,
    ).toBe(true);

    expect(
      registerSchema.safeParse({
        fullName: 'A',
        email: 'invalid-email',
        password: '123',
      }).success,
    ).toBe(false);
  });

  it('enforces matching passwords on password reset', () => {
    expect(
      resetPasswordSchema.safeParse({
        password: 'NewPassword123!',
        confirmPassword: 'MismatchPassword',
      }).success,
    ).toBe(false);
  });

  it('enforces valid organization slugs', () => {
    expect(
      createOrganizationSchema.safeParse({
        name: 'Rahman Distribution',
        slug: 'rahman-distribution',
      }).success,
    ).toBe(true);

    expect(
      createOrganizationSchema.safeParse({
        name: 'Rahman Distribution',
        slug: 'bad slug!',
      }).success,
    ).toBe(false);
  });

  it('forbids inviting OWNER directly via inviteMemberSchema', () => {
    expect(
      inviteMemberSchema.safeParse({
        email: 'staff@rahmandist.bd',
        roleCode: 'OWNER',
      }).success,
    ).toBe(false);

    expect(
      inviteMemberSchema.safeParse({
        email: 'staff@rahmandist.bd',
        roleCode: 'ACCOUNTANT',
      }).success,
    ).toBe(true);
  });
});
