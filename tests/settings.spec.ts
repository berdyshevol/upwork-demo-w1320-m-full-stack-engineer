import { test, expect } from '@playwright/test';

test('BYOK settings: provider switch updates key label and models; Save and Clear manage localStorage.byok', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByText('Anthropic API key')).toBeVisible();
  await expect(page.getByTestId('model')).toHaveValue('claude-haiku-4-5');

  await page.getByTestId('provider').selectOption('openai');
  await expect(page.getByText('OpenAI API key')).toBeVisible();
  await expect(page.getByTestId('model')).toHaveValue('gpt-4o-mini');

  await page.getByTestId('provider').selectOption('google');
  await expect(page.getByText('Google API key')).toBeVisible();
  await expect(page.getByTestId('model').locator('option')).toHaveCount(2);
  await page.getByTestId('model').selectOption('gemini-2.5-pro');
  await page.getByTestId('api-key').fill('test-key-123');
  await page.getByTestId('save-key').click();

  const saved = await page.evaluate(() => localStorage.getItem('byok'));
  expect(JSON.parse(saved!)).toEqual({ provider: 'google', apiKey: 'test-key-123', model: 'gemini-2.5-pro' });

  await page.goto('/control-plane');
  await expect(page.getByTestId('ai-mode')).toContainText('Google');
  await expect(page.getByTestId('byok-hint')).toHaveCount(0);

  await page.goto('/settings');
  await page.getByTestId('clear-key').click();
  expect(await page.evaluate(() => localStorage.getItem('byok'))).toBeNull();
  await page.goto('/control-plane');
  await expect(page.getByTestId('byok-hint')).toBeVisible();
});
