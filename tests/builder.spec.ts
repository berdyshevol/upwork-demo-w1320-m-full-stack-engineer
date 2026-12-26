import { test, expect } from '@playwright/test';

test('AC1: tier + add-ons + annual toggle update the sticky total, and the URL restores the config in a new tab', async ({ page, context }) => {
  await page.goto('/');
  await page.getByTestId('tier-growth').click();
  await expect(page.getByTestId('tier-growth')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('total-amount')).toHaveText('$3,500');

  await page.getByTestId('addon-ir247').check();
  await expect(page.getByTestId('total-amount')).toHaveText('$4,700');
  await page.getByTestId('addon-soc2').check();
  await expect(page.getByTestId('total-amount')).toHaveText('$5,600');
  await expect(page.getByTestId('total-period')).toHaveText(/month/);

  await page.getByTestId('billing-annual').click();
  // 5,600 × 12 × 0.85
  await expect(page.getByTestId('total-amount')).toHaveText('$57,120');
  await expect(page.getByTestId('total-period')).toHaveText(/year/);
  await expect(page.getByTestId('savings')).toContainText('$10,080');

  await expect(page).toHaveURL(/tier=growth/);
  await expect(page).toHaveURL(/billing=annual/);
  const url = page.url();
  expect(url).toContain('ir247');
  expect(url).toContain('soc2');

  const tab = await context.newPage();
  await tab.goto(url);
  await expect(tab.getByTestId('tier-growth')).toHaveAttribute('aria-checked', 'true');
  await expect(tab.getByTestId('addon-ir247')).toBeChecked();
  await expect(tab.getByTestId('addon-soc2')).toBeChecked();
  await expect(tab.getByTestId('addon-pentest')).not.toBeChecked();
  await expect(tab.getByTestId('total-amount')).toHaveText('$57,120');
  await expect(tab.getByTestId('billing-annual')).toHaveAttribute('aria-pressed', 'true');
});

test('edge: unknown tier/add-on ids in a shared URL fall back to safe defaults', async ({ page }) => {
  await page.goto('/?tier=platinum&addons=soc2,bogus,soc2&billing=weird');
  await expect(page.getByTestId('tier-starter')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('addon-soc2')).toBeChecked();
  // 1,500 + 900, monthly
  await expect(page.getByTestId('total-amount')).toHaveText('$2,400');
  await expect(page.getByTestId('total-period')).toHaveText(/month/);
});
