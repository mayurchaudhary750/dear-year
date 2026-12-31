import { expect, test } from '@playwright/test';

const runId = Date.now();
const email = `crud-${runId}@example.com`;
const password = 'CrudStrongPassword!2027';

test('Exhaustive CRUD, tab-switch year persistence, future-habit safety & zero console errors', async ({ page }) => {
  const consoleErrors: string[] = [];
  const serverErrors: string[] = [];
  const badResponses: string[] = [];

  page.on('pageerror', (err) => consoleErrors.push(`[pageerror] ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[console.error] ${msg.text()}`);
  });
  page.on('response', (res) => {
    const s = res.status();
    if (s >= 500) serverErrors.push(`[HTTP ${s}] ${res.url()}`);
    else if (s >= 400 && !res.url().includes('/auth/me')) badResponses.push(`[HTTP ${s}] ${res.url()}`);
  });

  // 1. Register & complete onboarding (default 2027)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/signup');
  await page.locator('#signup-name').fill('CRUD Auditor');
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

  // 2. Screenshot regression: create a 2027-01-01 future habit, visit /dashboard?year=2026 -> must NOT appear as checkable today!
  await page.goto('/habits');
  await page.getByRole('button', { name: /new habit/i }).click();
  await page.getByLabel('Habit title').fill('Future Habit 2027');
  await page.getByLabel('Start date').fill('2027-01-01');
  await page.getByRole('button', { name: /create habit/i }).click();
  await expect(page.getByText('Future Habit 2027')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/Starts Jan 1/i).first()).toBeVisible();
  const futureCheckBtn = page.getByRole('button', { name: /Future Habit 2027 starts on 2027-01-01/i });
  await expect(futureCheckBtn).toBeDisabled();

  await page.goto('/dashboard?year=2026');
  await expect(page.getByRole('heading', { name: 'Welcome, CRUD Auditor' })).toBeVisible();
  await expect(page.getByText(/start Jan 1/i)).toBeVisible();

  // 3. Year persistence regression: switch 2026 -> 2028 on /dashboard, then switch tabs -> MUST stay 2028!
  await page.getByRole('button', { name: /Tracking 2026/i }).first().click();
  await page.getByRole('menuitemradio', { name: /2028/i }).click();
  await expect(page.getByRole('button', { name: /Tracking 2028/i }).first()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(300);

  for (const linkName of ['Year', 'Habits', 'Goals', 'Journal', 'Today']) {
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: linkName, exact: true }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: /Tracking 2028/i }).first()).toBeVisible({ timeout: 10_000 });
  }

  // Switch back to 2027 for remaining CRUD checks
  await page.getByRole('button', { name: /Tracking 2028/i }).first().click();
  await page.getByRole('menuitemradio', { name: /2027/i }).click();
  await expect(page.getByRole('button', { name: /Tracking 2027/i }).first()).toBeVisible({ timeout: 10_000 });

  // 4. Habit detail: edit title + pull startDate to 2026-12-29 + permanently delete
  await page.goto('/habits');
  await page.getByRole('link', { name: 'Future Habit 2027', exact: true }).click();
  await page.waitForURL(/\/habits\/[0-9a-f-]+/);
  await page.getByRole('button', { name: /^edit$/i }).click();
  await page.getByLabel('Habit title').fill('Updated Habit');
  await page.getByLabel('Start date').fill('2026-12-29');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByRole('heading', { name: 'Updated Habit' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await page.getByRole('button', { name: /delete permanently/i }).click();
  await page.waitForURL(/\/habits$/);
  await expect(page.getByText('Updated Habit')).not.toBeVisible();

  // 5. Goals full CRUD: create MANUAL goal -> edit on card -> detail edit -> add/toggle/delete milestone -> delete goal
  await page.goto('/goals');
  await page.getByRole('button', { name: /new goal/i }).click();
  await page.getByLabel('Goal title').fill('Ship Calm App');
  await page.getByLabel('Progress mode').selectOption('MANUAL');
  await page.getByRole('button', { name: /create goal/i }).click();
  await expect(page.getByText('Ship Calm App')).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: 'Edit goal Ship Calm App' }).click();
  await page.getByLabel('Edit goal title').fill('Ship Calm App v2');
  await page.getByLabel('Progress (%)').fill('40');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByText('Ship Calm App v2')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('40%')).toBeVisible();

  await page.getByRole('link', { name: 'Ship Calm App v2', exact: true }).click();
  await page.waitForURL(/\/goals\/[0-9a-f-]+/);
  await page.getByRole('button', { name: /edit goal/i }).click();
  await page.getByLabel('Goal title').fill('Ship Calm App v3');
  await page.getByLabel('Progress (%)').fill('80');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByRole('heading', { name: 'Ship Calm App v3' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('80%')).toBeVisible();

  await page.getByLabel('New milestone title').fill('Beta launch');
  await page.getByRole('button', { name: /^add$/i }).click();
  await expect(page.getByText('Beta launch')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: /delete milestone beta launch/i }).click();
  await expect(page.getByText('Beta launch')).not.toBeVisible();

  await page.getByRole('button', { name: 'Delete goal' }).click();
  await page.getByRole('button', { name: /^delete$/i }).click();
  await page.waitForURL(/\/goals$/);
  await expect(page.getByText('Ship Calm App v3')).not.toBeVisible();

  // 6. Journal full CRUD: create -> edit -> delete
  await page.goto('/journal/new');
  await page.getByPlaceholder('Optional title...').fill('Quiet Morning');
  await page.getByPlaceholder(/write your note/i).fill('First line of reflection.');
  await page.getByRole('button', { name: /save entry/i }).click();
  await page.waitForURL(/\/journal\/[0-9a-f-]+/, { timeout: 10_000 });
  await page.getByRole('button', { name: /^edit$/i }).click();
  await page.getByLabel('Entry title').fill('Quiet Morning Edited');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByRole('heading', { name: 'Quiet Morning Edited' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete entry' }).click();
  await page.getByRole('button', { name: /^delete$/i }).click();
  await page.waitForURL(/\/journal$/);

  // 7. Countdowns full CRUD: create -> edit -> delete
  await page.goto('/countdowns');
  await page.getByRole('button', { name: /add countdown/i }).first().click();
  await page.getByLabel('Title').fill('Trip to Kyoto');
  await page.getByRole('button', { name: /save countdown/i }).click();
  await expect(page.getByText('Trip to Kyoto')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Edit Trip to Kyoto' }).click();
  await page.getByLabel('Title').fill('Trip to Tokyo');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByText('Trip to Tokyo')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete Trip to Tokyo' }).click();
  await page.getByRole('button', { name: /^delete$/i }).click();
  await expect(page.getByRole('heading', { name: 'Trip to Tokyo' })).not.toBeVisible({ timeout: 10_000 });

  // 7b. Wellness CRUD: log mood & delete, log workout & delete, log weight & delete
  await page.goto('/wellness');
  await page.getByPlaceholder('Optional note...').fill('Calm audit mood');
  await page.getByRole('button', { name: /log mood/i }).click();
  await page.waitForTimeout(300);

  // Use API for guaranteed 2027-scoped mood/workout/weight entries so list rows render regardless of today's year (Dec 2026)
  const csrf = (await page.context().cookies()).find((c) => c.name === 'lt_csrf')?.value ?? '';
  await page.request.fetch('http://localhost:3000/api/v1/mood-logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', 'X-CSRF-Token': csrf },
    data: { entryDate: '2027-01-02', score: 4, factors: [], note: 'CRUD Mood 2027' },
  });
  await page.request.fetch('http://localhost:3000/api/v1/fitness/workouts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', 'X-CSRF-Token': csrf },
    data: { workoutDate: '2027-01-02', activityType: 'RUNNING', title: 'CRUD Run 2027', durationMinutes: 30 },
  });
  await page.request.fetch('http://localhost:3000/api/v1/fitness/weight', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', 'X-CSRF-Token': csrf },
    data: { logDate: '2027-01-02', weightGrams: 70000 },
  });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByText('CRUD Mood 2027')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete mood log 2027-01-02' }).click();
  await expect(page.getByText('CRUD Mood 2027')).not.toBeVisible({ timeout: 10_000 });

  await page.getByRole('tab', { name: /fitness/i }).click();
  await expect(page.getByText('CRUD Run 2027')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete workout CRUD Run 2027' }).click();
  await expect(page.getByText('CRUD Run 2027')).not.toBeVisible({ timeout: 10_000 });

  await page.getByRole('tab', { name: /weight/i }).click();
  await expect(page.getByRole('button', { name: 'Delete weight log 2027-01-02' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete weight log 2027-01-02' }).click();
  await expect(page.getByRole('button', { name: 'Delete weight log 2027-01-02' })).not.toBeVisible({ timeout: 10_000 });

  // 8. Learning full CRUD: create -> edit item -> add/edit/delete note -> delete item
  await page.goto('/learning');
  await page.getByRole('button', { name: /add item/i }).first().click();
  await page.getByLabel('Title').fill('Designing Data-Intensive Apps');
  await page.getByRole('button', { name: /save item/i }).click();
  await expect(page.getByText('Designing Data-Intensive Apps')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('link', { name: 'Designing Data-Intensive Apps' }).click();
  await page.waitForURL(/\/learning\/[0-9a-f-]+/);
  await page.getByRole('button', { name: /^edit$/i }).click();
  await page.getByLabel('Item title').fill('DDIA 2nd Ed');
  await page.getByLabel('Item status').selectOption('IN_PROGRESS');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByRole('heading', { name: 'DDIA 2nd Ed' })).toBeVisible({ timeout: 10_000 });

  await page.getByLabel('New reading note').fill('Replication lag matters.');
  await page.getByRole('button', { name: /add note/i }).click();
  await expect(page.getByText('Replication lag matters.')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Delete note' }).click();
  await expect(page.getByText('Replication lag matters.')).not.toBeVisible();

  await page.getByRole('button', { name: 'Delete item' }).click();
  await page.getByRole('button', { name: /^delete$/i }).click();
  await page.waitForURL(/\/learning$/);

  // 9. Clean up synthetic account
  await page.goto('/settings');
  await page.getByRole('tab', { name: /security/i }).click();
  await page.getByLabel('Current password to confirm account deletion').fill(password);
  await page.getByRole('button', { name: /delete account/i }).click();
  await page.getByRole('button', { name: /delete permanently/i }).click();
  await page.waitForURL(/\/($|login$)/, { timeout: 15_000 });

  expect(serverErrors, `HTTP 5xx errors:\n${serverErrors.join('\n')}`).toEqual([]);
  expect(badResponses, `Unexpected HTTP 4xx errors:\n${badResponses.join('\n')}`).toEqual([]);
  expect(consoleErrors, `Console/page errors:\n${consoleErrors.join('\n')}`).toEqual([]);
});
