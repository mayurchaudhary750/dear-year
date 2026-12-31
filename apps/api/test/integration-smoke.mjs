#!/usr/bin/env node
/**
 * Live API, PostgreSQL Constraint, Date/Leap-Year, INR Finance, Privacy & Cross-User IDOR Integration Suite.
 *
 * Usage:
 *   BASE_URL=http://localhost:3000/api/v1 ORIGIN=http://localhost:3000 node apps/api/test/integration-smoke.mjs
 */

const BASE = process.env.BASE_URL || 'http://localhost:3000/api/v1';
const ORIGIN = process.env.ORIGIN || 'http://localhost:3000';
const DIRECT_API = process.env.DIRECT_API_URL || BASE;

const failures = [];
let passed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failures.push({ label, detail });
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

class Client {
  constructor(name) {
    this.name = name;
    this.jar = {};
  }

  captureCookies(res) {
    const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of list) {
      const [pair] = c.split(';');
      if (!pair) continue;
      const idx = pair.indexOf('=');
      if (idx <= 0) continue;
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      if (!v || c.includes('Max-Age=0')) delete this.jar[k];
      else this.jar[k] = v;
    }
  }

  cookieHeader(omit = []) {
    const skip = new Set(omit);
    return Object.entries(this.jar)
      .filter(([k]) => !skip.has(k))
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async req(path, opts = {}) {
    const method = opts.method || 'GET';
    const headers = { ...(opts.headers || {}) };
    if (opts.origin !== null && method !== 'GET' && method !== 'HEAD') {
      headers['Origin'] = opts.origin ?? ORIGIN;
    }
    if (!opts.skipCsrf && method !== 'GET' && method !== 'HEAD' && this.jar.lt_csrf) {
      headers['X-CSRF-Token'] = this.jar.lt_csrf;
    }
    if (!opts.noCookies) {
      const ck = this.cookieHeader(opts.omitCookies || []);
      if (ck) headers['Cookie'] = ck;
    }
    let body = opts.body;
    if (body !== undefined && !(body instanceof Uint8Array) && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const url = opts.absoluteUrl || `${BASE}${path}`;
    const res = await fetch(url, { method, headers, body });
    if (!opts.skipCookieCapture) this.captureCookies(res);
    const ct = res.headers.get('content-type') || '';
    const payload = ct.includes('application/json') ? await res.json().catch(() => null) : await res.text().catch(() => '');
    return { status: res.status, headers: res.headers, body: payload };
  }
}

// 1x1 valid PNG (67 bytes)
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
  'hex',
);

const runId = Date.now();
const userAEmail = `qa-a-${runId}@example.com`;
const userBEmail = `qa-b-${runId}@example.com`;
const passA = 'QaStrongPassword!2027A';
const passB = 'QaStrongPassword!2027B';

const A = new Client('A');
const B = new Client('B');
const anon = new Client('ANON');

async function cleanupUser(client, password) {
  try {
    const res = await client.req('/users/me', {
      method: 'DELETE',
      body: { currentPassword: password, confirmation: 'DELETE MY ACCOUNT' },
    });
    return res;
  } catch {
    return null;
  }
}

(async () => {
  console.log(`\nRunning integration suite against ${BASE}\n`);

  // 1. Health & unauthenticated guards
  const health = await anon.req('/health/ready');
  assert(health.status === 200 && health.body?.data?.database === 'connected', 'Health ready returns 200 + connected DB');
  const unauthDash = await anon.req('/dashboard');
  assert(unauthDash.status === 401, 'Unauthenticated GET /dashboard returns 401');

  // 2. Register User A & User B
  const regA = await A.req('/auth/register', { method: 'POST', body: { displayName: 'Alice SecretName', email: userAEmail, password: passA } });
  assert(regA.status === 201 && Boolean(A.jar.lt_access && A.jar.lt_refresh && A.jar.lt_csrf), 'Register User A sets HttpOnly + CSRF cookies');
  const regB = await B.req('/auth/register', { method: 'POST', body: { displayName: 'Bob Tester', email: userBEmail, password: passB } });
  assert(regB.status === 201, 'Register User B succeeds');

  const dupA = await anon.req('/auth/register', { method: 'POST', body: { displayName: 'Dup', email: userAEmail.toUpperCase(), password: passA } });
  assert(dupA.status === 409, 'Case-insensitive duplicate email returns 409');

  // 3. CSRF fail-closed checks
  const csrfCrossOrigin = await A.req('/goals', {
    method: 'POST',
    origin: 'https://evil.example',
    body: { trackingYear: 2027, title: 'Bad', startDate: '2027-01-01', timeframe: 'ANNUAL', progressMode: 'MANUAL' },
  });
  assert(csrfCrossOrigin.status === 403, 'CSRF rejects mismatched Origin (403)');

  const csrfMissingCookie = await A.req('/goals', {
    method: 'POST',
    origin: null,
    skipCsrf: true,
    omitCookies: ['lt_csrf'],
    body: { trackingYear: 2027, title: 'Bad', startDate: '2027-01-01', timeframe: 'ANNUAL', progressMode: 'MANUAL' },
  });
  assert(csrfMissingCookie.status === 403, 'CSRF fails closed when lt_csrf cookie + Origin omitted (403)', `got ${csrfMissingCookie.status}`);

  // 4. Refresh token concurrent race test
  const oldRefreshA = A.jar.lt_refresh;
  const [ref1, ref2] = await Promise.all([
    A.req('/auth/refresh', { method: 'POST', skipCookieCapture: true }),
    A.req('/auth/refresh', { method: 'POST', skipCookieCapture: true }),
  ]);
  const bothOk = ref1.status === 201 && ref2.status === 201;
  assert(!bothOk && (ref1.status === 201 || ref2.status === 201), 'Concurrent refresh rotation allows at most 1 winner (no TOCTOU)', `got ${ref1.status}, ${ref2.status}`);
  // Re-login A cleanly after reuse detection likely revoked family
  await A.req('/auth/login', { method: 'POST', body: { email: userAEmail, password: passA } });
  assert(Boolean(oldRefreshA) && Boolean(A.jar.lt_refresh), 'Re-login A restores valid session');

  // 5. Onboarding & repeat-call idempotency
  const ob1 = await A.req('/users/me/onboarding', {
    method: 'PATCH',
    body: {
      displayName: 'Alice SecretName',
      timezone: 'Asia/Kolkata',
      trackingYear: 2027,
      weekStartsOn: 1,
      unitSystem: 'METRIC',
      defaultCurrency: 'INR',
      intention: 'Private secret intention text',
      preset: 'balanced',
      enabledModules: ['habits', 'goals', 'journal', 'mood', 'fitness', 'finance', 'learning', 'countdowns', 'wrapped', 'sharing'],
      starterHabits: [{ title: 'Morning Walk', habitType: 'BOOLEAN', scheduleKind: 'DAILY' }],
      firstGoalTitle: 'Read 12 books',
    },
  });
  assert(ob1.status === 200, 'Onboarding completes for User A (INR, Asia/Kolkata, 2027)', `got ${ob1.status}`);
  const ob2 = await A.req('/users/me/onboarding', {
    method: 'PATCH',
    body: {
      displayName: 'Alice SecretName',
      timezone: 'Asia/Kolkata',
      trackingYear: 2027,
      weekStartsOn: 1,
      unitSystem: 'METRIC',
      defaultCurrency: 'INR',
      intention: 'Private secret intention text',
      preset: 'balanced',
      enabledModules: ['habits', 'goals', 'journal', 'mood', 'fitness', 'finance', 'learning', 'countdowns', 'wrapped', 'sharing'],
      starterHabits: [{ title: 'Morning Walk', habitType: 'BOOLEAN', scheduleKind: 'DAILY' }],
      firstGoalTitle: 'Read 12 books',
    },
  });
  const habitsAfterOb = await A.req('/habits');
  assert(ob2.status === 409 && habitsAfterOb.body?.data?.length === 1, 'Repeat onboarding returns 409 and does not duplicate starter habits', `status=${ob2.status}, habits=${habitsAfterOb.body?.data?.length}`);

  // 6. Leap year 2028 + archived year guard
  const add2028 = await A.req('/years', { method: 'POST', body: { year: 2028, intention: 'Leap year test' } });
  assert(add2028.status === 201, 'Add leap year 2028 succeeds');
  const dayFeb29 = await A.req('/days/2028-02-29', { method: 'PUT', body: { dayRating: 5, highlight: 'Leap day worked!' } });
  assert(dayFeb29.status === 200 && dayFeb29.body?.data?.entryDate === '2028-02-29', 'Leap-day 2028-02-29 daily entry persists as exact DATE');
  const dash2028 = await A.req('/dashboard?year=2028');
  assert(dash2028.status === 200 && dash2028.body?.data?.yearProgress?.totalDays === 366, 'Dashboard reports 366 days for leap year 2028');

  const add2026 = await A.req('/years', { method: 'POST', body: { year: 2026, intention: 'Past archive' } });
  assert(add2026.status === 201, 'Add year 2026 succeeds');
  await A.req('/years/2026', { method: 'PATCH', body: { status: 'ARCHIVED' } });
  const archDay = await A.req('/days/2026-05-01', { method: 'PUT', body: { highlight: 'Should block' } });
  assert(archDay.status === 409, 'Archived year blocks PUT /days/2026-05-01 (409)');
  const archJournal = await A.req('/journal', { method: 'POST', body: { entryDate: '2026-05-01', entryType: 'JOURNAL', bodyMarkdown: 'Should block' } });
  const archMood = await A.req('/mood-logs', { method: 'POST', body: { entryDate: '2026-05-01', score: 3 } });
  assert(archJournal.status === 409, 'Archived year blocks POST /journal (409)', `got ${archJournal.status}`);
  assert(archMood.status === 409, 'Archived year blocks POST /mood-logs (409)', `got ${archMood.status}`);

  // 7. Habits & HABIT_LINKED goal dashboard progress
  const habitRes = await A.req('/habits', {
    method: 'POST',
    body: {
      title: 'Deep Work',
      habitType: 'BOOLEAN',
      scheduleKind: 'DAILY',
      startDate: '2027-01-01',
    },
  });
  assert(habitRes.status === 201, 'Create habit succeeds', `got ${habitRes.status}`);
  const habitId = habitRes.body?.data?.id;
  await A.req(`/habits/${habitId}/logs/2027-01-02`, { method: 'PUT', body: { status: 'COMPLETED' } });

  const goalRes = await A.req('/goals', {
    method: 'POST',
    body: {
      trackingYear: 2027,
      title: 'Private Goal Alpha',
      category: 'CAREER',
      timeframe: 'ANNUAL',
      progressMode: 'HABIT_LINKED',
      startDate: '2027-01-01',
      isPinned: true,
    },
  });
  assert(goalRes.status === 201, 'Create HABIT_LINKED goal succeeds');
  const goalId = goalRes.body?.data?.id;
  const linkHab = await A.req(`/goals/${goalId}/habits`, {
    method: 'PUT',
    body: { habits: [{ habitId, targetCompletions: 2 }, { habitId, targetCompletions: 2 }] },
  });
  assert(linkHab.status === 200, 'PUT /goals/:id/habits handles duplicate habitIds cleanly', `got ${linkHab.status}`);
  const dash2027 = await A.req('/dashboard?year=2027');
  const linkedGoalOnDash = (dash2027.body?.data?.activeGoals || []).find((g) => g.id === goalId);
  assert(linkedGoalOnDash?.progressPct === 50, 'Dashboard computes HABIT_LINKED goal progress (50%, not 0%)', `got ${linkedGoalOnDash?.progressPct}`);

  // 8. Finance INR + multi-currency + cross-kind category guard
  const accInr1 = await A.req('/finance/accounts', { method: 'POST', body: { name: 'HDFC Savings', accountType: 'CHECKING', currency: 'INR', openingBalanceMinor: 0 } });
  const accInr2 = await A.req('/finance/accounts', { method: 'POST', body: { name: 'FD Vault', accountType: 'SAVINGS', currency: 'INR', openingBalanceMinor: 0 } });
  const accUsd = await A.req('/finance/accounts', { method: 'POST', body: { name: 'USD Card', accountType: 'CASH', currency: 'USD', openingBalanceMinor: 0 } });
  const catInc = await A.req('/finance/categories', { method: 'POST', body: { name: 'Salary', kind: 'INCOME' } });
  const catExp = await A.req('/finance/categories', { method: 'POST', body: { name: 'Groceries', kind: 'EXPENSE' } });
  assert(accInr1.status === 201 && accInr2.status === 201 && accUsd.status === 201, 'Create INR & USD finance accounts');

  const txInc = await A.req('/finance/transactions', {
    method: 'POST',
    body: { accountId: accInr1.body.data.id, categoryId: catInc.body.data.id, txType: 'INCOME', amountMinor: 12500000, txDate: '2027-01-05', payee: 'Employer' },
  });
  const txExp = await A.req('/finance/transactions', {
    method: 'POST',
    body: { accountId: accInr1.body.data.id, categoryId: catExp.body.data.id, txType: 'EXPENSE', amountMinor: 3279900, txDate: '2027-01-06', payee: 'Market' },
  });
  const txUsd = await A.req('/finance/transactions', {
    method: 'POST',
    body: { accountId: accUsd.body.data.id, categoryId: catInc.body.data.id, txType: 'INCOME', amountMinor: 10000, txDate: '2027-01-06', payee: 'Client' },
  });
  const trOk = await A.req('/finance/transfers', {
    method: 'POST',
    body: { fromAccountId: accInr1.body.data.id, toAccountId: accInr2.body.data.id, amountMinor: 1000000, txDate: '2027-01-07' },
  });
  const trCross = await A.req('/finance/transfers', {
    method: 'POST',
    body: { fromAccountId: accInr1.body.data.id, toAccountId: accUsd.body.data.id, amountMinor: 1000, txDate: '2027-01-07' },
  });
  assert(txInc.status === 201 && txExp.status === 201 && txUsd.status === 201 && trOk.status === 201, 'INR/USD transactions & paired transfer succeed');
  assert(trCross.status >= 400 && trCross.status < 500, 'Cross-currency transfer rejected');

  const badPatch = await A.req(`/finance/transactions/${txExp.body.data.id}`, {
    method: 'PATCH',
    body: { txType: 'INCOME' },
  });
  assert(badPatch.status === 422, 'PATCH transaction rejects cross-kind category mismatch (422)', `got ${badPatch.status}`);

  const badBudget = await A.req('/finance/budgets', {
    method: 'PUT',
    body: { categoryId: catInc.body.data.id, year: 2027, month: 1, currency: 'INR', limitMinor: 500000 },
  });
  assert(badBudget.status === 422, 'PUT budget rejects INCOME category (422)', `got ${badBudget.status}`);

  const archFinTx = await A.req('/finance/transactions', {
    method: 'POST',
    body: { accountId: accInr1.body.data.id, categoryId: catExp.body.data.id, txType: 'EXPENSE', amountMinor: 500, txDate: '2026-05-01' },
  });
  assert(archFinTx.status === 409, 'Archived year blocks POST /finance/transactions (409)', `got ${archFinTx.status}`);

  const finSum = await A.req('/finance/summary?year=2027');
  const inrSum = (finSum.body?.data?.currencies || []).find((c) => c.currency === 'INR');
  const usdSum = (finSum.body?.data?.currencies || []).find((c) => c.currency === 'USD');
  assert(inrSum?.incomeMinor === '12500000' && inrSum?.expenseMinor === '3279900' && usdSum?.incomeMinor === '10000', 'INR & USD totals grouped separately and transfers excluded');

  // 9. Journal & Media upload security
  const journalRes = await A.req('/journal', {
    method: 'POST',
    body: { entryDate: '2027-01-05', entryType: 'JOURNAL', title: 'Private Journal', bodyMarkdown: 'Secret diary body' },
  });
  assert(journalRes.status === 201, 'Create journal entry succeeds', `got ${journalRes.status}`);

  const intentSvg = await A.req('/media/upload-intents', { method: 'POST', body: { purpose: 'JOURNAL_ATTACHMENT', mimeType: 'image/png', sizeBytes: 40 } });
  const uploadUrlSvg = new URL(intentSvg.body.data.uploadUrl);
  await A.req('', { method: 'PUT', absoluteUrl: `${DIRECT_API}/media/${intentSvg.body.data.assetId}/upload${uploadUrlSvg.search}`, body: Buffer.from('<svg onload=alert(1)>'), headers: { 'Content-Type': 'image/png' }, noCookies: true, skipCsrf: true });
  const compSvg = await A.req(`/media/${intentSvg.body.data.assetId}/complete`, { method: 'POST' });
  assert(compSvg.status === 415, 'Spoofed SVG upload rejected (415)', `got ${compSvg.status}`);

  const intentPng = await A.req('/media/upload-intents', { method: 'POST', body: { purpose: 'JOURNAL_ATTACHMENT', mimeType: 'image/png', sizeBytes: TINY_PNG.length } });
  const uploadUrlPng = new URL(intentPng.body.data.uploadUrl);
  const upPng = await A.req('', { method: 'PUT', absoluteUrl: `${DIRECT_API}/media/${intentPng.body.data.assetId}/upload${uploadUrlPng.search}`, body: TINY_PNG, headers: { 'Content-Type': 'image/png' }, noCookies: true, skipCsrf: true });
  const compPng = await A.req(`/media/${intentPng.body.data.assetId}/complete`, { method: 'POST' });
  assert(upPng.status === 200 && compPng.status === 201, 'Valid PNG upload + completion succeeds');
  const signedPng = await A.req(`/media/${intentPng.body.data.assetId}/url`);
  const fileRes = await A.req('', { absoluteUrl: `${DIRECT_API}/media/${intentPng.body.data.assetId}/file${new URL(signedPng.body.data.url).search}`, noCookies: true });
  assert(fileRes.status === 200 && fileRes.headers.get('x-content-type-options') === 'nosniff', 'Signed media download serves nosniff header');
  assert((fileRes.headers.get('content-security-policy') || '').includes('sandbox'), 'Signed media download sets CSP sandbox header');

  // 10. Sharing privacy redaction + revoke
  const cardA = await A.req('/shares/cards', {
    method: 'POST',
    body: {
      cardType: 'YEAR_IN_PIXELS',
      format: 'STORY_9_16',
      trackingYear: 2027,
      privacy: { showDisplayName: false, showExactCounts: false, showReflection: false, showFinance: false },
    },
  });
  assert(cardA.status === 201, 'Create private-flags share card succeeds', `got ${cardA.status}`);
  const linkA = await A.req('/shares/links', {
    method: 'POST',
    body: {
      shareCardId: cardA.body.data.id,
      cardType: 'YEAR_IN_PIXELS',
      format: 'STORY_9_16',
      trackingYear: 2027,
      privacy: { showDisplayName: false, showExactCounts: false, showReflection: false, showFinance: false },
    },
  });
  assert(linkA.status === 201, 'Create public share link succeeds', `got ${linkA.status}`);
  const shareToken = linkA.body.data.url.split('/s/')[1];
  const pubRead = await anon.req(`/public/shares/${shareToken}`);
  const pubStr = JSON.stringify(pubRead.body?.data?.snapshot || {});
  assert(pubRead.status === 200 && pubRead.headers.get('x-robots-tag')?.includes('noindex'), 'Public share link returns 200 + X-Robots-Tag noindex');
  assert(
    !pubStr.includes('Alice SecretName') &&
      !pubStr.includes('Private secret intention') &&
      !pubStr.includes('pixelLevels') &&
      !pubStr.includes(userAEmail),
    'Public share snapshot redacts name, intention, email & pixelLevels when disabled',
    pubStr.slice(0, 220),
  );

  // 11. Exports (JSON + CSV_ZIP) + GET /exports BigInt fix + no storageKey leak
  const expJson = await A.req('/exports', { method: 'POST', body: { format: 'JSON' } });
  const expZip = await A.req('/exports', { method: 'POST', body: { format: 'CSV_ZIP' } });
  assert(expJson.status === 201 && expZip.status === 201, 'POST /exports JSON and CSV_ZIP succeed');
  const expList = await A.req('/exports');
  const expListStr = JSON.stringify(expList.body || {});
  assert(expList.status === 200 && !expListStr.includes('storageKey'), 'GET /exports returns 200 (BigInt safe) and hides storageKey', `status=${expList.status}`);
  const expDl = await A.req(`/exports/${expJson.body.data.id}/download`);
  assert(expDl.status === 200 && expDl.headers.get('x-content-type-options') === 'nosniff', 'Export download returns 200 + nosniff');

  // 12. Cross-User IDOR Matrix (User B tries to access/link/delete User A's resources!)
  const idorChecks = [
    ['IDOR GET habit', await B.req(`/habits/${habitId}`)],
    ['IDOR GET goal', await B.req(`/goals/${goalId}`)],
    ['IDOR GET journal', await B.req(`/journal/${journalRes.body.data.id}`)],
    ['IDOR PATCH finance tx', await B.req(`/finance/transactions/${txInc.body.data.id}`, { method: 'PATCH', body: { note: 'pwn' } })],
    ['IDOR DELETE finance account', await B.req(`/finance/accounts/${accInr1.body.data.id}`, { method: 'DELETE' })],
    ['IDOR GET media url', await B.req(`/media/${intentPng.body.data.assetId}/url`)],
    ['IDOR DELETE share card', await B.req(`/shares/cards/${cardA.body.data.id}`, { method: 'DELETE' })],
    ['IDOR link foreign shareCardId', await B.req('/shares/links', { method: 'POST', body: { shareCardId: cardA.body.data.id, cardType: 'DAILY', format: 'SQUARE_1_1', trackingYear: 2027, privacy: { showDisplayName: false, showExactCounts: false, showReflection: false, showFinance: false } } })],
    ['IDOR GET export', await B.req(`/exports/${expJson.body.data.id}`)],
    ['IDOR download export', await B.req(`/exports/${expJson.body.data.id}/download`)],
  ];
  for (const [label, res] of idorChecks) {
    assert(res.status === 404 || res.status === 403, label, `got ${res.status}`);
  }

  // Revoke share link -> 410
  const rev = await A.req(`/shares/links/${linkA.body.data.id}`, { method: 'DELETE' });
  const pubAfterRev = await anon.req(`/public/shares/${shareToken}`);
  assert(rev.status === 200 && pubAfterRev.status === 410, 'Revoked share link returns 410');

  // 13. Input validation (no 500s!)
  const badUuid = await A.req('/goals/not-a-uuid');
  const badHabitUuid = await A.req('/habits/not-a-uuid');
  const badYear1 = await A.req('/dashboard?year=99999');
  const badYear2 = await A.req('/analytics/overview?year=50');
  const badMonth = await A.req('/finance/summary?year=2027&month=13');
  assert(badUuid.status >= 400 && badUuid.status < 500, 'Malformed UUID returns 4xx (not 500)', `got ${badUuid.status}`);
  assert(badHabitUuid.status >= 400 && badHabitUuid.status < 500, 'Malformed habit UUID returns 4xx (not 500)', `got ${badHabitUuid.status}`);
  assert(badYear1.status >= 400 && badYear1.status < 500, 'Out-of-range dashboard year returns 4xx (not 500)', `got ${badYear1.status}`);
  assert(badYear2.status >= 400 && badYear2.status < 500, 'Out-of-range analytics year returns 4xx (not 500)', `got ${badYear2.status}`);
  assert(badMonth.status >= 400 && badMonth.status < 500, 'Invalid finance month=13 returns 4xx (not 500)', `got ${badMonth.status}`);

  const anHab = await A.req('/analytics/habits?year=2027');
  assert(anHab.status === 200 && Array.isArray(anHab.body?.data?.weekdayConsistency), 'GET /analytics/habits returns 200 with due-day weekdayConsistency');
  const learnItem = await A.req('/learning/items', { method: 'POST', body: { itemType: 'BOOK', title: 'Test Book', startedDate: '2027-06-10', progressUnit: 'PAGES', progressTotal: 100 } });
  const badLearnDates = await A.req(`/learning/items/${learnItem.body.data.id}`, { method: 'PATCH', body: { finishedDate: '2027-05-01' } });
  assert(learnItem.status === 201 && badLearnDates.status === 422, 'PATCH learning item rejects finishedDate < startedDate (422)', `got ${badLearnDates.status}`);

  // 13b. Phase 4 Bug-Audit Regression Matrix
  const uuidEndpoints = [
    ['PATCH goals/:id/milestones/:mid', await A.req('/goals/not-a-uuid/milestones/not-a-uuid', { method: 'PATCH', body: { isCompleted: true } })],
    ['DELETE goals/:id/milestones/:mid', await A.req('/goals/not-a-uuid/milestones/not-a-uuid', { method: 'DELETE' })],
    ['POST goals/:id/progress', await A.req('/goals/not-a-uuid/progress', { method: 'POST', body: { logDate: '2027-01-10', manualProgressPct: 50 } })],
    ['DELETE journal/:id', await A.req('/journal/not-a-uuid', { method: 'DELETE' })],
    ['PATCH tags/:id', await A.req('/tags/not-a-uuid', { method: 'PATCH', body: { name: 'valid' } })],
    ['DELETE tags/:id', await A.req('/tags/not-a-uuid', { method: 'DELETE' })],
    ['PATCH fitness/weight/:id', await A.req('/fitness/weight/not-a-uuid', { method: 'PATCH', body: { weightGrams: 70000 } })],
    ['DELETE fitness/weight/:id', await A.req('/fitness/weight/not-a-uuid', { method: 'DELETE' })],
    ['PATCH finance/accounts/:id', await A.req('/finance/accounts/not-a-uuid', { method: 'PATCH', body: { name: 'x' } })],
    ['PATCH finance/categories/:id', await A.req('/finance/categories/not-a-uuid', { method: 'PATCH', body: { name: 'x' } })],
    ['DELETE finance/transfers/:gid', await A.req('/finance/transfers/not-a-uuid', { method: 'DELETE' })],
    ['GET learning/items/:id', await A.req('/learning/items/not-a-uuid')],
    ['POST learning/items/:id/notes', await A.req('/learning/items/not-a-uuid/notes', { method: 'POST', body: { bodyMarkdown: 'hi' } })],
    ['DELETE learning/items/:id/notes/:nid', await A.req('/learning/items/not-a-uuid/notes/not-a-uuid', { method: 'DELETE' })],
    ['PATCH countdowns/:id', await A.req('/countdowns/not-a-uuid', { method: 'PATCH', body: { title: 'x' } })],
    ['DELETE countdowns/:id', await A.req('/countdowns/not-a-uuid', { method: 'DELETE' })],
  ];
  for (const [label, res] of uuidEndpoints) {
    assert(res.status === 404, `UuidParamPipe ${label} -> 404`, `got ${res.status}`);
  }

  const badQueries = [
    ['goals?status=BOGUS', await A.req('/goals?status=BOGUS')],
    ['goals?year=99999', await A.req('/goals?year=99999')],
    ['habits?status=BOGUS', await A.req('/habits?status=BOGUS')],
    ['journal?type=BOGUS', await A.req('/journal?type=BOGUS')],
    ['journal?tag=a&tag=b', await A.req('/journal?tag=a&tag=b')],
    ['finance/transactions?accountId=bad', await A.req('/finance/transactions?accountId=bad')],
    ['finance/budgets?year=99999&month=1', await A.req('/finance/budgets?year=99999&month=1')],
    ['learning/items?status=BOGUS', await A.req('/learning/items?status=BOGUS')],
  ];
  for (const [label, res] of badQueries) {
    assert(res.status === 422, `Query validation ${label} -> 422`, `got ${res.status}`);
  }

  // Archived year creates with archivedAt != null and rejects writes with 409
  const archYear = await A.req('/years', { method: 'POST', body: { year: 2025, status: 'ARCHIVED' } });
  assert(archYear.status === 201 && Boolean(archYear.body?.data?.archivedAt), 'POST /years ARCHIVED sets archivedAt != null', JSON.stringify(archYear.body?.data));
  const archChecks = [
    ['POST goals in archived 2025', await A.req('/goals', { method: 'POST', body: { trackingYear: 2025, title: 'Blocked', startDate: '2025-01-01' } })],
    ['POST weight in archived 2025', await A.req('/fitness/weight', { method: 'POST', body: { logDate: '2025-05-01', weightGrams: 70000 } })],
    ['PUT daily-metrics in archived 2025', await A.req('/fitness/daily-metrics/2025-05-01', { method: 'PUT', body: { waterMl: 2000 } })],
    ['POST learning session in archived 2025', await A.req('/learning/sessions', { method: 'POST', body: { sessionDate: '2025-05-01', topic: 'Old', durationMinutes: 20 } })],
  ];
  for (const [label, res] of archChecks) {
    assert(res.status === 409, `${label} -> 409`, `got ${res.status}`);
  }

  // Habit pause/resume off-by-one fix
  const prHabit = await A.req('/habits', { method: 'POST', body: { title: 'PauseTest', startDate: '2027-01-01', scheduleKind: 'DAILY' } });
  const prId = prHabit.body?.data?.id;
  await A.req(`/habits/${prId}/pause`, { method: 'POST', body: { startDate: '2027-01-10' } });
  await A.req(`/habits/${prId}/resume`, { method: 'POST', body: { resumeDate: '2027-01-12' } });
  const prGet = await A.req(`/habits/${prId}`);
  const endPeriod = prGet.body?.data?.statusPeriods?.[0]?.endDate;
  assert(endPeriod === '2027-01-11', 'Habit resume sets endDate = resumeDate - 1 (2027-01-11)', `got ${endPeriod}`);

  // Dashboard activeGoalsCount reflects total beyond top-3 cap
  for (let i = 1; i <= 4; i++) {
    await A.req('/goals', { method: 'POST', body: { trackingYear: 2027, title: `CountGoal ${i}`, startDate: '2027-01-01' } });
  }
  const dashCount = await A.req('/dashboard?year=2027');
  assert(
    dashCount.status === 200 && dashCount.body?.data?.activeGoals?.length === 3 && dashCount.body?.data?.activeGoalsCount >= 4,
    'Dashboard caps activeGoals at 3 while returning full activeGoalsCount >= 4',
    `len=${dashCount.body?.data?.activeGoals?.length}, count=${dashCount.body?.data?.activeGoalsCount}`,
  );

  // Learning enums + session sync on delete
  const paperOk = await A.req('/learning/items', { method: 'POST', body: { itemType: 'PAPER', title: 'Valid Paper', progressUnit: 'NONE' } });
  const skillBad = await A.req('/learning/items', { method: 'POST', body: { itemType: 'SKILL', title: 'Bad Skill', progressUnit: 'HOURS' } });
  assert(paperOk.status === 201 && skillBad.status === 422, 'Learning accepts PAPER/NONE (201) and rejects SKILL/HOURS (422)');
  const ls = await A.req('/learning/sessions', { method: 'POST', body: { learningItemId: learnItem.body.data.id, sessionDate: '2027-06-11', topic: 'Ch 1', durationMinutes: 30, progressDelta: 25 } });
  const afterAdd = await A.req(`/learning/items/${learnItem.body.data.id}`);
  await A.req(`/learning/sessions/${ls.body.data.id}`, { method: 'DELETE' });
  const afterDel = await A.req(`/learning/items/${learnItem.body.data.id}`);
  assert(
    afterAdd.body?.data?.progressCurrent === 25 && afterDel.body?.data?.progressCurrent === 0,
    'Learning session create/delete syncs item progressCurrent',
    `add=${afterAdd.body?.data?.progressCurrent}, del=${afterDel.body?.data?.progressCurrent}`,
  );

  // Countdowns POST returns computed fields; share GOAL_COMPLETION unknown id -> 404
  const cdPost = await A.req('/countdowns', { method: 'POST', body: { title: 'Test Event', targetDate: '2027-12-31', category: 'Test', recurrence: 'NONE' } });
  assert(cdPost.status === 201 && typeof cdPost.body?.data?.daysDelta === 'number' && cdPost.body?.data?.effectiveDate === '2027-12-31', 'POST /countdowns returns computed effectiveDate & daysDelta');
  const badGoalShare = await A.req('/shares/cards/preview', {
    method: 'POST',
    body: {
      cardType: 'GOAL_COMPLETION',
      format: 'SQUARE_1_1',
      trackingYear: 2027,
      referenceEntityId: '00000000-0000-4000-8000-000000000099',
      privacy: { showDisplayName: false, showExactCounts: true, showReflection: false, showFinance: false },
    },
  });
  assert(badGoalShare.status === 404, 'GOAL_COMPLETION share with unknown referenceEntityId returns 404', `got ${badGoalShare.status}`);

  // New CRUD endpoints: GET /habits/:id/logs & PATCH /learning/items/:id/notes/:noteId
  const hLogs = await A.req(`/habits/${prId}/logs`);
  assert(hLogs.status === 200 && Array.isArray(hLogs.body?.data), 'GET /habits/:id/logs returns 200 array');
  const noteCreate = await A.req(`/learning/items/${learnItem.body.data.id}/notes`, { method: 'POST', body: { bodyMarkdown: 'Initial note' } });
  const notePatch = await A.req(`/learning/items/${learnItem.body.data.id}/notes/${noteCreate.body?.data?.id}`, { method: 'PATCH', body: { bodyMarkdown: 'Updated note' } });
  assert(noteCreate.status === 201 && notePatch.status === 200 && notePatch.body?.data?.bodyMarkdown === 'Updated note', 'PATCH /learning/items/:id/notes/:noteId updates note');

  // Screenshot regression: future-start habit must be excluded from dashboard todaysHabits & counted in upcomingHabitsCount
  const futureHabit = await A.req('/habits', {
    method: 'POST',
    body: { title: 'Future 2028 Habit', habitType: 'BOOLEAN', startDate: '2028-01-01', scheduleKind: 'DAILY' },
  });
  const dashToday = await A.req('/dashboard?year=2027&date=2027-06-01');
  const inToday = (dashToday.body?.data?.todaysHabits || []).some((h) => h.id === futureHabit.body?.data?.id);
  assert(
    dashToday.status === 200 && !inToday && (dashToday.body?.data?.upcomingHabitsCount ?? 0) >= 1,
    'Dashboard excludes future-start habits from todaysHabits and sets upcomingHabitsCount',
    `inToday=${inToday} upcoming=${dashToday.body?.data?.upcomingHabitsCount}`,
  );
  // Pulling habit startDate earlier works; pushing startDate past an existing log is rejected (422)
  const fhId = futureHabit.body?.data?.id;
  const moveBack = await A.req(`/habits/${fhId}`, { method: 'PATCH', body: { startDate: '2027-06-01' } });
  const logOnStart = await A.req(`/habits/${fhId}/logs/2027-06-01`, { method: 'PUT', body: { status: 'COMPLETED' } });
  const movePastLog = await A.req(`/habits/${fhId}`, { method: 'PATCH', body: { startDate: '2027-06-05' } });
  assert(
    moveBack.status === 200 && logOnStart.status === 200 && movePastLog.status === 422,
    'PATCH /habits/:id allows moving startDate earlier and rejects moving past existing logs (422)',
    `moveBack=${moveBack.status} log=${logOnStart.status} movePast=${movePastLog.status}`,
  );
  // Ops endpoints: /health/metrics & /meta/capabilities features
  const metricsRes = await anon.req('/health/metrics');
  assert(metricsRes.status === 200 && typeof metricsRes.body?.data?.requests?.total === 'number', 'GET /health/metrics returns live counters in non-prod');
  const capsRes = await anon.req('/meta/capabilities');
  assert(capsRes.status === 200 && typeof capsRes.body?.data?.features?.signupsEnabled === 'boolean', 'GET /meta/capabilities exposes kill-switch feature flags');

  // 14. Logout with expired/missing access cookie (refresh cookie only!)
  const logoutRefreshOnly = await B.req('/auth/logout', { method: 'POST', omitCookies: ['lt_access'] });
  assert(logoutRefreshOnly.status === 201 || logoutRefreshOnly.status === 200, 'POST /auth/logout succeeds with refresh cookie only', `got ${logoutRefreshOnly.status}`);
  await B.req('/auth/login', { method: 'POST', body: { email: userBEmail, password: passB } });

  // 15. Delete account with finance transactions (RESTRICT FK cascade order)
  const delA = await cleanupUser(A, passA);
  const delB = await cleanupUser(B, passB);
  assert(delA?.status === 200, 'DELETE /users/me succeeds for User A with finance transactions', `got ${delA?.status}`);
  assert(delB?.status === 200, 'DELETE /users/me succeeds for User B', `got ${delB?.status}`);

  console.log(`\nSummary: ${passed} passed, ${failures.length} failed\n`);
  if (failures.length > 0) {
    process.exitCode = 1;
  }
})().catch(async (err) => {
  console.error('Fatal integration script error:', err);
  await cleanupUser(A, passA);
  await cleanupUser(B, passB);
  process.exit(1);
});
