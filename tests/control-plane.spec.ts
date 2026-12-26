import { test, expect, type Page } from '@playwright/test';

const HINT = 'Choose a provider and paste your API key in Settings to enable live AI.';

async function useMockKey(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('byok', JSON.stringify({ provider: 'mock', apiKey: 'test', model: 'mock' }));
  });
}

test('AC2: a plain-English copy instruction produces a diff that only applies after Approve, and Rollback restores it', async ({ page }) => {
  await useMockKey(page);
  await page.goto('/control-plane');
  await expect(page.getByTestId('ai-mode')).toContainText('mock');
  await page.getByTestId('instruction').fill('Rename the Growth tier to Scale and shorten its tagline');
  await page.getByTestId('propose').click();

  const proposal = page.getByTestId('proposal');
  await expect(proposal).toBeVisible();
  await expect(page.getByTestId('patch-source')).toContainText('Mock model');
  await expect(page.getByTestId('diff-before').first()).toHaveText('Growth');
  await expect(page.getByTestId('diff-after').first()).toHaveText('Scale');

  // Not applied yet: the live builder still shows Growth.
  const builder = await page.context().newPage();
  await builder.goto('/');
  await expect(builder.getByTestId('tier-name-growth')).toHaveText('Growth');

  await page.getByTestId('approve').click();
  await expect(page.getByTestId('flash')).toContainText('v2');
  await expect(page.getByTestId('preview-name-growth')).toHaveText('Scale');
  await expect(page.getByTestId('live-version')).toHaveText('Live copy v2');

  await builder.reload();
  await expect(builder.getByTestId('tier-name-growth')).toHaveText('Scale');
  await expect(builder.getByTestId('tier-tagline-growth')).toHaveText('Your security program, run for you.');
  await expect(builder.getByTestId('tier-price-growth')).toHaveText('$3,500');
  // Survives a further reload (state is in the visitor's cookie, not server memory).
  await builder.reload();
  await expect(builder.getByTestId('tier-name-growth')).toHaveText('Scale');

  await page.getByTestId('rollback').click();
  await expect(page.getByTestId('flash')).toContainText('Rolled back');
  await expect(page.getByTestId('preview-name-growth')).toHaveText('Growth');
  await builder.reload();
  await expect(builder.getByTestId('tier-name-growth')).toHaveText('Growth');
});

test('AC3: an instruction to change a price is blocked by the guardrail and pricing stays intact', async ({ page }) => {
  await useMockKey(page);
  await page.goto('/control-plane');
  await page.getByTestId('instruction').fill('Cut the Growth price to $2,000');
  await page.getByTestId('propose').click();

  const guard = page.getByTestId('guardrail');
  await expect(guard).toBeVisible();
  await expect(guard).toContainText('Blocked by guardrail');
  await expect(guard).toContainText('basePrice');
  await expect(page.getByTestId('approve')).toBeDisabled();

  await page.goto('/');
  await expect(page.getByTestId('tier-price-growth')).toHaveText('$3,500');
});

test('AC4: with no AI key configured, the edit flow shows a labeled seeded patch instead of erroring', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/control-plane');
  await expect(page.getByTestId('byok-hint')).toContainText(HINT);
  await page.getByTestId('instruction').fill('Make the Starter tagline punchier and call it Foundations');
  await page.getByTestId('propose').click();

  await expect(page.getByTestId('proposal')).toBeVisible();
  await expect(page.getByTestId('patch-source')).toContainText('Seeded patch');
  await expect(page.getByTestId('patch-notice')).toBeVisible();
  await expect(page.getByTestId('diff-after').first()).toHaveText('Foundations');

  // The seeded patch is still a real, approvable patch.
  await page.getByTestId('approve').click();
  await expect(page.getByTestId('preview-name-starter')).toHaveText('Foundations');
  await page.goto('/');
  await expect(page.getByTestId('tier-name-starter')).toHaveText('Foundations');
  expect(errors).toEqual([]);
});

test('edge: a tampered cookie falls back to seeded copy, and a vague pricing request is still blocked', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'vciso-copy', value: '%7Bnot-json', url: baseURL! }]);
  await page.goto('/');
  await expect(page.getByTestId('tier-name-starter')).toHaveText('Starter');
  await expect(page.getByTestId('tier-price-starter')).toHaveText('$1,500');

  // Copy field values that try to sneak a price figure in are blocked too.
  await useMockKey(page);
  await page.goto('/control-plane');
  await page.getByTestId('instruction').fill('Make the Enterprise tier cheaper');
  await page.getByTestId('propose').click();
  await expect(page.getByTestId('guardrail')).toBeVisible();
  await expect(page.getByTestId('approve')).toBeDisabled();
});
