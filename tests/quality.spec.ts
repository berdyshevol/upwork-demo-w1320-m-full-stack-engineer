import { test, expect } from '@playwright/test';

test('AC5: builder and control plane load and are interactive quickly on mobile and desktop with no console errors', async ({ browser }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/'); // warm compile in dev
    const start = Date.now();
    await page.reload();
    await page.getByTestId('tier-enterprise').click();
    await expect(page.getByTestId('total-amount')).toHaveText('$7,500');
    expect(Date.now() - start).toBeLessThan(5000);
    await expect(page.getByTestId('summary')).toBeInViewport();

    await page.goto('/control-plane');
    await expect(page.getByTestId('instruction')).toBeVisible();
    await page.goto('/settings');
    await expect(page.getByTestId('provider')).toBeVisible();
    expect(errors).toEqual([]);
    await ctx.close();
  }
});
