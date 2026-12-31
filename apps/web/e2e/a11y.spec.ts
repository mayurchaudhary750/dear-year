import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const runId = Date.now();
const email = `e2e-a11y-${runId}@example.com`;
const password = 'A11yStrongPassword!2027';

async function scanCriticalAndSerious(
  page: import('@playwright/test').Page,
  label: string,
  findings: string[],
) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const severe = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  if (severe.length > 0) {
    findings.push(
      `Route ${label}:\n${severe
        .map(
          (v) =>
            `  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nodes) -> ${v.nodes
              .map((n) => n.target.join(' '))
              .slice(0, 5)
              .join('; ')}`,
        )
        .join('\n')}`,
    );
  }
}

test('WCAG 2.1 AA accessibility scan across public and authenticated routes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const findings: string[] = [];

  for (const route of ['/', '/features', '/pricing', '/login', '/signup', '/forgot-password']) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await scanCriticalAndSerious(page, route, findings);
  }

  // Register synthetic user to scan authenticated screens, then delete cleanly.
  await page.goto('/signup');
  await page.locator('#signup-name').fill('A11y Audit User');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByRole('button', { name: /create account/i }).click();
  await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 15_000 });

  if (page.url().includes('/onboarding')) {
    await scanCriticalAndSerious(page, '/onboarding', findings);
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /enter|finish|complete/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
  }

  const appRoutes = [
    '/dashboard',
    '/calendar',
    '/habits',
    '/goals',
    '/journal',
    '/wellness',
    '/finance',
    '/learning',
    '/countdowns',
    '/analytics',
    '/wrapped',
    '/share',
    '/settings',
  ];
  for (const route of appRoutes) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await scanCriticalAndSerious(page, route, findings);
  }

  // Clean up test user before asserting so test rows never leak
  await page.goto('/settings');
  await page.getByRole('tab', { name: /security/i }).click();
  await page.getByLabel('Current password to confirm account deletion').fill(password);
  await page.getByRole('button', { name: /delete account/i }).click();
  await page.getByRole('button', { name: /delete permanently/i }).click();
  await page.waitForURL(/\/($|login$)/, { timeout: 15_000 });

  expect(findings, `Axe critical/serious violations:\n${findings.join('\n')}`).toEqual([]);
});
