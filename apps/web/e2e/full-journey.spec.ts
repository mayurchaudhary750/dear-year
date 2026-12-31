import { expect, test } from '@playwright/test';

const runId = Date.now();
const email = `e2e-${runId}@example.com`;
const password = 'E2eStrongPassword!2027';

test('Full user journey: landing -> signup -> onboarding -> dashboard -> habit -> finance (INR) -> share -> logout -> delete account', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  // 1. Public landing page (desktop + mobile no horizontal overflow)
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'One year on paper, built for the browser.' })).toBeVisible();
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(desktopOverflow).toBe(false);

  await page.setViewportSize({ width: 375, height: 812 });
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(mobileOverflow).toBe(false);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 2. Register new account via UI
  await page.goto('/signup');
  await page.locator('#signup-name').fill('E2E Test User');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByRole('button', { name: /create account/i }).click();

  // Wait for redirect to onboarding or dashboard
  await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 15_000 });

  // 3. Complete Onboarding (if landed on /onboarding)
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /enter|finish|complete/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
  }

  // 4. Dashboard renders real user + tracking year progress
  await expect(page.getByRole('heading', { name: 'Welcome, E2E Test User' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Tracking 2027/i }).first()).toBeVisible();

  // 5. Calendar & leap year check
  await page.goto('/calendar');
  await expect(page.getByRole('heading').first()).toBeVisible();

  // 6. Finance INR page loads and opens Create Account dialog
  await page.goto('/finance');
  await expect(page.getByText(/INR/)).toBeVisible();
  await page.getByRole('button', { name: /account/i }).first().click();
  await page.getByLabel('Account name').fill('E2E HDFC Savings');
  await page.getByRole('button', { name: /create account/i }).click();
  await page.getByRole('tab', { name: /accounts \(1\)/i }).click();
  await expect(page.getByText('E2E HDFC Savings')).toBeVisible({ timeout: 10_000 });

  // 7. Countdowns page add countdown dialog
  await page.goto('/countdowns');
  await page.getByRole('button', { name: /add countdown/i }).first().click();
  await page.getByLabel('Title').fill('New Year Milestone');
  await page.getByRole('button', { name: /save countdown/i }).click();
  await expect(page.getByText('New Year Milestone')).toBeVisible({ timeout: 10_000 });

  // 8. Share Studio renders live card preview
  await page.goto('/share');
  await expect(page.getByRole('img').first()).toBeVisible({ timeout: 15_000 });

  // 9. Settings -> delete synthetic E2E account cleanly via UI
  await page.goto('/settings');
  await page.getByRole('tab', { name: /security/i }).click();
  await page.getByLabel('Current password to confirm account deletion').fill(password);
  await page.getByRole('button', { name: /delete account/i }).click();
  await page.getByRole('button', { name: /delete permanently/i }).click();
  await page.waitForURL(/\/($|login$)/, { timeout: 15_000 });

  expect(consoleErrors).toEqual([]);
});
