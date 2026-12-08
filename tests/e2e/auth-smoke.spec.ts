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

    for (const protectedRoute of ['/customers', '/sales/orders', '/sales/invoices', '/collections']) {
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
});
