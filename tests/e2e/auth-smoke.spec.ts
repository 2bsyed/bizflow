import { expect, test } from '@playwright/test';

test.describe('BizFlow Auth & Protected Routes Smoke', () => {
  test('renders home page and redirects unauthenticated dashboard access to login', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        name: /Control your stock\. Control your credit\. Understand your business\./i,
      }),
    ).toBeVisible();

    await page.goto('/overview');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Sign in to BizFlow/i })).toBeVisible();

    for (const protectedRoute of [
      '/customers',
      '/sales/orders',
      '/sales/invoices',
      '/collections',
      '/purchases/orders',
      '/purchases/receipts',
      '/suppliers',
      '/suppliers/payables',
      '/reports',
    ]) {
      await page.goto(protectedRoute);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('renders register and forgot-password pages cleanly', async ({ page }) => {
    await page.goto('/register');
    await expect(
      page.getByRole('heading', { name: /Create your BizFlow account/i }),
    ).toBeVisible();

    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: /Reset your password/i })).toBeVisible();
  });

  test('renders interactive landing workflow tabs, pricing plans toggle, and images cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Interactive workflow tabs switch cleanly
    await page.getByRole('tab', { name: /Sales & Credit Control/i }).click();
    await expect(
      page.getByRole('heading', { name: /Credit-checked sales orders without double deductions/i }),
    ).toBeVisible();

    // Pricing billing interval toggle switches Annual <-> Monthly prices cleanly
    await expect(page.getByText('৳6,900')).toBeVisible();
    await page.getByRole('button', { name: 'Monthly' }).click();
    await expect(page.getByText('৳8,500')).toBeVisible();

    // Verify no horizontal overflow at mobile width
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
  });
});
