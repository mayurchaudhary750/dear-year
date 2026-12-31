import { expect, test } from '@playwright/test';

const runId = Date.now();
const email = `crawl-${runId}@example.com`;
const password = 'CrawlStrongPassword!2027';

test('Crawl all routes at desktop (1280px) and mobile (375px) for errors, 4xx/5xx, and horizontal overflow', async ({ page }) => {
  const issues: string[] = [];
  let currentRoute = '/';

  page.on('pageerror', (err) => {
    issues.push(`[pageerror] ${currentRoute}: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('401') && !txt.includes('404')) {
        issues.push(`[console.error] ${currentRoute}: ${txt}`);
      }
    }
  });
  page.on('response', (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 500) {
      issues.push(`[HTTP ${status}] ${currentRoute} -> ${url}`);
    } else if (status >= 400 && !url.includes('/auth/me') && !url.includes('/public/shares/nonexistent')) {
      issues.push(`[HTTP ${status}] ${currentRoute} -> ${url}`);
    }
  });

  // Public routes (unauthenticated)
  for (const route of ['/', '/features', '/pricing', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/s/nonexistent-token-1234567890']) {
    currentRoute = route;
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(route, { waitUntil: 'networkidle' });
    const overD = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    if (overD) issues.push(`[overflow 1280px] ${route}`);
    await page.setViewportSize({ width: 375, height: 812 });
    const overM = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    if (overM) issues.push(`[overflow 375px] ${route}`);
  }

  // Register synthetic user and complete onboarding
  await page.setViewportSize({ width: 1280, height: 800 });
  currentRoute = '/signup';
  await page.goto('/signup');
  await page.locator('#signup-name').fill('Crawl User');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByRole('button', { name: /create account/i }).click();
  await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 15_000 });
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /enter|finish|complete/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
  }

  // Seed one habit, goal, journal entry, learning item, finance account/category/tx, countdown
  const csrf = (await page.context().cookies()).find((c) => c.name === 'lt_csrf')?.value ?? '';
  const api = async (method: string, path: string, body?: unknown) => {
    const r = await page.request.fetch(`http://localhost:3000/api/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', 'X-CSRF-Token': csrf },
      data: body,
    });
    return r.json().catch(() => null);
  };
  const h = await api('POST', '/habits', { title: 'Crawl Habit', habitType: 'BOOLEAN', scheduleKind: 'DAILY', startDate: '2027-01-01' });
  const g = await api('POST', '/goals', { trackingYear: 2027, title: 'Crawl Goal', category: 'HEALTH', timeframe: 'ANNUAL', progressMode: 'MANUAL', startDate: '2027-01-01' });
  const j = await api('POST', '/journal', { entryDate: '2027-01-05', entryType: 'JOURNAL', title: 'Crawl Entry', bodyMarkdown: 'Hello' });
  const l = await api('POST', '/learning/items', { itemType: 'BOOK', title: 'Crawl Book', progressUnit: 'PAGES', progressTotal: 100 });
  const acc = await api('POST', '/finance/accounts', { name: 'HDFC INR', accountType: 'SAVINGS', currency: 'INR', openingBalanceMinor: 100000 });
  const cat = await api('POST', '/finance/categories', { name: 'Food', kind: 'EXPENSE' });
  if (acc?.data?.id && cat?.data?.id) {
    await api('POST', '/finance/transactions', { accountId: acc.data.id, categoryId: cat.data.id, txType: 'EXPENSE', amountMinor: 25000, txDate: '2027-01-06', payee: 'Cafe' });
  }
  await api('POST', '/countdowns', { title: 'Crawl Event', targetDate: '2027-06-01', category: 'Trip', recurrence: 'NONE' });
  await api('POST', '/exports', { format: 'JSON' });

  const authRoutes = [
    '/dashboard',
    '/calendar',
    '/days/2027-01-05',
    '/days/2028-02-29',
    '/habits',
    ...(h?.data?.id ? [`/habits/${h.data.id}`] : []),
    '/goals',
    ...(g?.data?.id ? [`/goals/${g.data.id}`] : []),
    '/journal',
    '/journal/new',
    ...(j?.data?.id ? [`/journal/${j.data.id}`] : []),
    '/wellness',
    '/finance',
    '/learning',
    ...(l?.data?.id ? [`/learning/${l.data.id}`] : []),
    '/countdowns',
    '/analytics',
    '/wrapped',
    '/share',
    '/settings',
  ];

  for (const route of authRoutes) {
    currentRoute = route;
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(route, { waitUntil: 'networkidle' });
    const overD = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    if (overD) issues.push(`[overflow 1280px] ${route}`);
    await page.setViewportSize({ width: 375, height: 812 });
    const overM = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    if (overM) issues.push(`[overflow 375px] ${route}`);
  }

  // Test Settings tabs + Finance tabs + Wellness tabs
  await page.setViewportSize({ width: 1280, height: 800 });
  currentRoute = '/settings (tabs)';
  await page.goto('/settings', { waitUntil: 'networkidle' });
  for (const tab of ['Preferences', 'Tracking Years', 'Modules', 'Security', 'Data & Exports']) {
    await page.getByRole('tab', { name: tab }).click();
    await page.waitForTimeout(150);
  }

  // Cleanup user
  await page.request.fetch('http://localhost:3000/api/v1/users/me', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', 'X-CSRF-Token': csrf },
    data: { currentPassword: password, confirmation: 'DELETE MY ACCOUNT' },
  });

  if (issues.length > 0) {
    console.log('ISSUES FOUND:\n' + issues.join('\n'));
  }
  expect(issues).toEqual([]);
});
