'use client';

import * as React from 'react';
import { ArrowLeftRight, Eye, EyeOff, Plus, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  CURRENCY_EXPONENTS,
  SUPPORTED_CURRENCIES,
  formatMinorCurrency,
  getTodayInTimezone,
  parseLocalDate,
  type LocalDateString,
} from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { StatCard } from '@/components/shared/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/features/auth/auth-context';
import {
  financeApi,
  type FinanceAccountDto,
  type FinanceBudgetDto,
  type FinanceCategoryDto,
  type FinanceSummaryDto,
  type FinanceTxDto,
} from '@/features/finance/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

function parseMajorToMinor(
  raw: string,
  currency: string,
  options: { allowZero?: boolean; allowNegative?: boolean } = {},
): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) return null;
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;
  const isNeg = Boolean(match[1]);
  if (isNeg && !options.allowNegative) return null;
  const exp = CURRENCY_EXPONENTS[currency.toUpperCase()] ?? 2;
  const wholePart = match[2] ?? '0';
  const fracPart = match[3] ?? '';
  if (fracPart.length > exp) return null; // Reject excess decimals instead of rounding silently.
  const minorBig = BigInt(wholePart + fracPart.padEnd(exp, '0')) * (isNeg ? -1n : 1n);
  if (!options.allowZero && !options.allowNegative && minorBig <= 0n) return null;
  if (minorBig > BigInt(Number.MAX_SAFE_INTEGER) || minorBig < BigInt(Number.MIN_SAFE_INTEGER)) {
    return null;
  }
  return Number(minorBig);
}

function currencyInputStep(currency: string): string {
  const exp = CURRENCY_EXPONENTS[currency.toUpperCase()] ?? 2;
  return exp === 0 ? '1' : (10 ** -exp).toFixed(exp);
}

export default function FinancePage() {
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const userTimezone = user?.preferences?.timezone ?? 'UTC';
  const defaultCurrency = user?.preferences?.defaultCurrency ?? 'INR';
  const todayLocal = getTodayInTimezone(userTimezone);

  const [masked, setMasked] = React.useState(user?.preferences?.hideFinanceBalances ?? false);
  const [accounts, setAccounts] = React.useState<FinanceAccountDto[]>([]);
  const [categories, setCategories] = React.useState<FinanceCategoryDto[]>([]);
  const [txs, setTxs] = React.useState<FinanceTxDto[]>([]);
  const [txNextCursor, setTxNextCursor] = React.useState<string | null>(null);
  const [loadingMoreTx, setLoadingMoreTx] = React.useState(false);
  const [budgets, setBudgets] = React.useState<FinanceBudgetDto[]>([]);
  const [summary, setSummary] = React.useState<FinanceSummaryDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [accOpen, setAccOpen] = React.useState(false);
  const [accName, setAccName] = React.useState('');
  const [accType, setAccType] = React.useState<'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT_CARD' | 'INVESTMENT' | 'WALLET' | 'OTHER'>('SAVINGS');
  const [accCurrency, setAccCurrency] = React.useState(defaultCurrency);
  const [accOpening, setAccOpening] = React.useState('0');

  const [txOpen, setTxOpen] = React.useState(false);
  const [txType, setTxType] = React.useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [txAccountId, setTxAccountId] = React.useState('');
  const [txCategoryId, setTxCategoryId] = React.useState('');
  const [txAmount, setTxAmount] = React.useState('');
  const [txDate, setTxDate] = React.useState(todayLocal);
  const [txPayee, setTxPayee] = React.useState('');
  const [newCatName, setNewCatName] = React.useState('');

  const [transferOpen, setTransferOpen] = React.useState(false);
  const [trFromId, setTrFromId] = React.useState('');
  const [trToId, setTrToId] = React.useState('');
  const [trAmount, setTrAmount] = React.useState('');
  const [trDate, setTrDate] = React.useState(todayLocal);
  const [trNote, setTrNote] = React.useState('');

  const [budgetOpen, setBudgetOpen] = React.useState(false);
  const [bgCategoryId, setBgCategoryId] = React.useState('');
  const [bgCurrency, setBgCurrency] = React.useState(defaultCurrency);
  const [bgLimit, setBgLimit] = React.useState('');

  const [saving, setSaving] = React.useState(false);
  const reqIdRef = React.useRef(0);

  const load = React.useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const currentMonth = parseLocalDate(getTodayInTimezone(userTimezone)).month;
      const [a, c, t, s, b] = await Promise.all([
        financeApi.listAccounts(),
        financeApi.listCategories(),
        financeApi.listTransactions({
          limit: 50,
          from: `${activeYear}-01-01`,
          to: `${activeYear}-12-31`,
        }),
        financeApi.summary(activeYear),
        financeApi.listBudgets(activeYear, currentMonth),
      ]);
      if (reqId !== reqIdRef.current) return;
      setAccounts(a);
      setCategories(c);
      setTxs(t.data);
      setTxNextCursor(t.pageInfo.nextCursor);
      setSummary(s);
      setBudgets(b);
      setTxAccountId((prev) => (prev && a.some((x) => x.id === prev) ? prev : (a[0]?.id ?? '')));
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(err);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [activeYear, userTimezone]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const loadMoreTxs = async () => {
    if (!txNextCursor || loadingMoreTx) return;
    setLoadingMoreTx(true);
    try {
      const res = await financeApi.listTransactions({
        limit: 50,
        from: `${activeYear}-01-01`,
        to: `${activeYear}-12-31`,
        cursor: txNextCursor,
      });
      setTxs((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.data.filter((x) => !seen.has(x.id))];
      });
      setTxNextCursor(res.pageInfo.nextCursor);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoadingMoreTx(false);
    }
  };

  const primary = summary?.currencies.find((c) => c.currency === defaultCurrency) ?? summary?.currencies[0];
  const currency = primary?.currency ?? defaultCurrency;
  const fmt = (minor: string | number, code = currency) => formatMinorCurrency(minor, code, { masked });
  const matchingCats = categories.filter((c) => c.kind === txType);
  const expenseCats = categories.filter((c) => c.kind === 'EXPENSE');
  const selectedTxAccount = accounts.find((a) => a.id === txAccountId);

  const openTxModal = () => {
    setTxAccountId((prev) => (prev && accounts.some((a) => a.id === prev) ? prev : (accounts[0]?.id ?? '')));
    setTxCategoryId((prev) =>
      prev && matchingCats.some((c) => c.id === prev) ? prev : (matchingCats[0]?.id ?? ''),
    );
    setTxOpen(true);
  };

  const openTransferModal = () => {
    const first = accounts[0];
    const sameCur = first ? accounts.find((a) => a.id !== first.id && a.currency === first.currency) : undefined;
    setTrFromId(first?.id ?? '');
    setTrToId(sameCur?.id ?? '');
    setTrAmount('');
    setTrNote('');
    setTransferOpen(true);
  };

  const openBudgetModal = () => {
    setBgCategoryId(expenseCats[0]?.id ?? '');
    setBgCurrency(currency);
    setBgLimit('');
    setBudgetOpen(true);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim() || saving) return;
    const openingMinor = parseMajorToMinor(accOpening || '0', accCurrency, { allowZero: true, allowNegative: true });
    if (openingMinor === null) {
      toast.error(`Enter a valid opening balance for ${accCurrency}.`);
      return;
    }
    setSaving(true);
    try {
      await financeApi.createAccount({
        name: accName.trim(),
        accountType: accType,
        currency: accCurrency.toUpperCase(),
        openingBalanceMinor: openingMinor,
      });
      setAccName('');
      setAccOpening('0');
      setAccOpen(false);
      toast.success('Account added.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveAccount = async (acc: FinanceAccountDto) => {
    try {
      await financeApi.updateAccount(acc.id, { isArchived: true });
      toast.success(`Archived ${acc.name}.`);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleAddCategoryInline = async () => {
    if (!newCatName.trim()) return;
    try {
      const created = await financeApi.createCategory({ name: newCatName.trim(), kind: txType });
      setCategories((prev) => [...prev, created]);
      setTxCategoryId(created.id);
      setNewCatName('');
      toast.success('Category added.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const account = accounts.find((a) => a.id === txAccountId);
    const amountMinor = account ? parseMajorToMinor(txAmount, account.currency) : null;
    if (!account || !txCategoryId || !amountMinor) {
      const exp = account ? (CURRENCY_EXPONENTS[account.currency.toUpperCase()] ?? 2) : 2;
      toast.error(`Select an account, category, and positive amount (up to ${exp} decimal places).`);
      return;
    }
    setSaving(true);
    try {
      await financeApi.createTransaction({
        accountId: account.id,
        categoryId: txCategoryId,
        txType,
        amountMinor,
        txDate,
        payee: txPayee.trim() || null,
      });
      setTxAmount('');
      setTxPayee('');
      setTxOpen(false);
      toast.success('Transaction recorded.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const fromAcc = accounts.find((a) => a.id === trFromId);
    const toAcc = accounts.find((a) => a.id === trToId);
    const amountMinor = fromAcc ? parseMajorToMinor(trAmount, fromAcc.currency) : null;
    if (!fromAcc || !toAcc || fromAcc.id === toAcc.id || !amountMinor) {
      toast.error('Select two distinct same-currency accounts and a valid positive amount.');
      return;
    }
    setSaving(true);
    try {
      await financeApi.createTransfer({
        fromAccountId: fromAcc.id,
        toAccountId: toAcc.id,
        amountMinor,
        txDate: trDate,
        note: trNote.trim() || undefined,
      });
      setTransferOpen(false);
      toast.success('Transfer recorded.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpsertBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const limitMinor = parseMajorToMinor(bgLimit, bgCurrency);
    if (!bgCategoryId || !limitMinor) {
      toast.error('Select an expense category and a valid positive limit.');
      return;
    }
    setSaving(true);
    try {
      const currentMonth = parseLocalDate(getTodayInTimezone(userTimezone)).month;
      await financeApi.upsertBudget({
        categoryId: bgCategoryId,
        year: activeYear,
        month: currentMonth,
        currency: bgCurrency,
        limitMinor,
      });
      setBudgetOpen(false);
      toast.success('Budget saved.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBudget = async (id: string) => {
    try {
      await financeApi.deleteBudget(id);
      toast.success('Budget removed.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteTx = async (tx: FinanceTxDto) => {
    try {
      if (tx.txType === 'TRANSFER' && tx.transferGroupId) {
        await financeApi.deleteTransfer(tx.transferGroupId);
        toast.success('Transfer removed.');
      } else {
        await financeApi.deleteTransaction(tx.id);
        toast.success('Transaction removed.');
      }
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Personal Finance</p>
              <Badge variant="neutral">{currency} · {activeYear}</Badge>
              {summary && summary.currencies.length > 1 && (
                <Badge variant="info">{summary.currencies.length} currencies tracked separately</Badge>
              )}
            </div>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Cashflow &amp; Budgets</h1>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Button variant="outline" size="sm" onClick={() => setAccOpen(true)}>
              <Plus className="h-4 w-4" /> Account
            </Button>
            <Button variant="outline" size="sm" disabled={accounts.length < 2} onClick={openTransferModal}>
              <ArrowLeftRight className="h-4 w-4" /> Transfer
            </Button>
            <Button size="sm" disabled={accounts.length === 0} onClick={openTxModal}>
              <Plus className="h-4 w-4" /> Transaction
            </Button>
            <Button variant="outline" size="sm" onClick={() => setMasked((m) => !m)}>
              {masked ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              {masked ? 'Show balances' : 'Hide balances'}
            </Button>
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-64 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load finance data" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Income" value={fmt(primary?.incomeMinor ?? 0)} sublabel="Transfers excluded" />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Expenses" value={fmt(primary?.expenseMinor ?? 0)} sublabel="Transfers excluded" />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Net cashflow" value={fmt(primary?.netCashflowMinor ?? 0)} sublabel="Exact minor units" />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Savings rate" value={masked ? '••%' : primary?.savingsRatePct != null ? `${primary.savingsRatePct}%` : '—'} sublabel="Net ÷ Income" />
            </div>

            <Tabs defaultValue="transactions" className="space-y-4">
              <TabsList>
                <TabsTrigger value="transactions">Transactions ({txs.length})</TabsTrigger>
                <TabsTrigger value="budgets">Budgets ({budgets.length})</TabsTrigger>
                <TabsTrigger value="accounts">Accounts ({accounts.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="transactions">
                {txs.length === 0 ? (
                  <EmptyState
                    icon={Wallet}
                    title="No transactions yet"
                    description="Create an account and record your first income or expense in your preferred currency."
                    action={
                      <Button size="sm" onClick={() => (accounts.length === 0 ? setAccOpen(true) : openTxModal())}>
                        {accounts.length === 0 ? 'Add account' : 'Record transaction'}
                      </Button>
                    }
                  />
                ) : (
                  <Card className="divide-y divide-border">
                    {txs.map((t) => (
                      <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-ink">{t.payee || t.category?.name || t.txType}</p>
                            <Badge variant={t.txType === 'TRANSFER' ? 'info' : 'neutral'}>{t.txType.toLowerCase()}</Badge>
                          </div>
                          <p className="text-xs text-ink-muted tabular-nums">{t.txDate} · {t.account.name}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold tabular-nums">
                            {t.txType === 'INCOME' ? '+' : t.txType === 'EXPENSE' ? '−' : t.direction > 0 ? '⇄ +' : '⇄ −'} {fmt(t.amountMinor, t.currency)}
                          </span>
                          <button
                            type="button"
                            aria-label={t.txType === 'TRANSFER' ? `Delete transfer ${t.payee || ''}` : `Delete transaction ${t.payee || t.category?.name || ''}`}
                            onClick={() => void handleDeleteTx(t)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {txNextCursor && (
                      <div className="flex justify-center p-3">
                        <Button variant="outline" size="sm" disabled={loadingMoreTx} onClick={() => void loadMoreTxs()}>
                          {loadingMoreTx ? 'Loading…' : 'Load more transactions'}
                        </Button>
                      </div>
                    )}
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="budgets" className="space-y-3">
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" disabled={expenseCats.length === 0} onClick={openBudgetModal}>
                    <Plus className="h-4 w-4" /> Set budget
                  </Button>
                </div>
                {budgets.length === 0 ? (
                  <EmptyState
                    icon={Wallet}
                    title="No budgets configured"
                    description="Set monthly limits per expense category."
                    action={expenseCats.length > 0 ? <Button size="sm" onClick={openBudgetModal}>Set budget</Button> : undefined}
                  />
                ) : (
                  <Card className="p-5 space-y-5">
                    {budgets.map((b) => (
                      <div key={b.id} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="font-medium text-ink">{b.category.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-ink-secondary tabular-nums">
                              {fmt(b.spentMinor, b.currency)} / {fmt(b.limitMinor, b.currency)} ({masked ? '••%' : `${b.pctUsed}%`})
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete ${b.category.name} budget`}
                              onClick={() => void handleDeleteBudget(b.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <Progress value={b.pctUsed} aria-label={`${b.category.name} budget usage`} className="h-2" />
                      </div>
                    ))}
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="accounts">
                {accounts.length === 0 ? (
                  <EmptyState
                    icon={Wallet}
                    title="No accounts yet"
                    description="Add your checking, savings, or cash wallet accounts."
                    action={<Button size="sm" onClick={() => setAccOpen(true)}>Add account</Button>}
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-3">
                    {accounts.map((acc) => (
                      <Card key={acc.id}>
                        <CardHeader className="flex-row items-start justify-between space-y-0">
                          <div>
                            <CardDescription>{acc.accountType} · {acc.currency}</CardDescription>
                            <CardTitle>{acc.name}</CardTitle>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Archive ${acc.name}`}
                            onClick={() => void handleArchiveAccount(acc)}
                          >
                            Archive
                          </Button>
                        </CardHeader>
                        <CardContent>
                          <p className="text-2xl font-semibold text-ink tabular-nums">{fmt(acc.balanceMinor, acc.currency)}</p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>

      <Dialog open={accOpen} onOpenChange={setAccOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New account</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateAccount(e)} className="space-y-4">
            <div>
              <label htmlFor="fa-name" className="mb-1.5 block text-xs font-medium text-ink">Account name</label>
              <Input id="fa-name" value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="e.g., HDFC Savings" required maxLength={80} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="fa-type" className="mb-1.5 block text-xs font-medium text-ink">Type</label>
                <select id="fa-type" value={accType} onChange={(e) => setAccType(e.target.value as typeof accType)} className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-ink">
                  <option value="SAVINGS">Savings</option>
                  <option value="CHECKING">Checking</option>
                  <option value="CASH">Cash</option>
                  <option value="WALLET">UPI / Wallet</option>
                  <option value="CREDIT_CARD">Credit card</option>
                  <option value="INVESTMENT">Investment</option>
                </select>
              </div>
              <div>
                <label htmlFor="fa-cur" className="mb-1.5 block text-xs font-medium text-ink">Currency</label>
                <select id="fa-cur" value={accCurrency} onChange={(e) => setAccCurrency(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-ink">
                  {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="fa-open" className="mb-1.5 block text-xs font-medium text-ink">Opening balance</label>
              <Input id="fa-open" type="number" step={currencyInputStep(accCurrency)} value={accOpening} onChange={(e) => setAccOpening(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAccOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !accName.trim()}>{saving ? 'Saving…' : 'Create account'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={txOpen} onOpenChange={setTxOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record transaction</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateTx(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" size="sm" variant={txType === 'EXPENSE' ? 'default' : 'outline'} onClick={() => { setTxType('EXPENSE'); setTxCategoryId(''); }}>Expense</Button>
              <Button type="button" size="sm" variant={txType === 'INCOME' ? 'default' : 'outline'} onClick={() => { setTxType('INCOME'); setTxCategoryId(''); }}>Income</Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ft-acc" className="mb-1.5 block text-xs font-medium text-ink">Account</label>
                <select id="ft-acc" value={txAccountId} onChange={(e) => setTxAccountId(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="ft-date" className="mb-1.5 block text-xs font-medium text-ink">Date</label>
                <Input id="ft-date" type="date" value={txDate} onChange={(e) => setTxDate(e.target.value as LocalDateString)} required />
              </div>
            </div>
            <div>
              <label htmlFor="ft-cat" className="mb-1.5 block text-xs font-medium text-ink">Category</label>
              <select id="ft-cat" value={txCategoryId} onChange={(e) => setTxCategoryId(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                <option value="">Select category…</option>
                {matchingCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <div className="mt-2 flex gap-2">
                <Input
                  aria-label="New category name"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      void handleAddCategoryInline();
                    }
                  }}
                  placeholder="Or create new category…"
                />
                <Button type="button" variant="outline" size="sm" disabled={!newCatName.trim()} onClick={() => void handleAddCategoryInline()}>Add</Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ft-amt" className="mb-1.5 block text-xs font-medium text-ink">Amount</label>
                <Input
                  id="ft-amt"
                  type="number"
                  step={currencyInputStep(selectedTxAccount?.currency ?? defaultCurrency)}
                  min={currencyInputStep(selectedTxAccount?.currency ?? defaultCurrency)}
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="ft-payee" className="mb-1.5 block text-xs font-medium text-ink">Payee / label</label>
                <Input id="ft-payee" value={txPayee} onChange={(e) => setTxPayee(e.target.value)} placeholder="Optional" maxLength={120} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setTxOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !txAccountId || !txCategoryId || !txAmount}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Transfer between accounts</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateTransfer(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tr-from" className="mb-1.5 block text-xs font-medium text-ink">From</label>
                <select id="tr-from" value={trFromId} onChange={(e) => setTrFromId(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="tr-to" className="mb-1.5 block text-xs font-medium text-ink">To</label>
                <select id="tr-to" value={trToId} onChange={(e) => setTrToId(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  <option value="">Select destination…</option>
                  {accounts.filter((a) => a.id !== trFromId).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tr-amt" className="mb-1.5 block text-xs font-medium text-ink">Amount</label>
                <Input
                  id="tr-amt"
                  type="number"
                  step={currencyInputStep(accounts.find((a) => a.id === trFromId)?.currency ?? defaultCurrency)}
                  min={currencyInputStep(accounts.find((a) => a.id === trFromId)?.currency ?? defaultCurrency)}
                  value={trAmount}
                  onChange={(e) => setTrAmount(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="tr-date" className="mb-1.5 block text-xs font-medium text-ink">Date</label>
                <Input id="tr-date" type="date" value={trDate} onChange={(e) => setTrDate(e.target.value as LocalDateString)} required />
              </div>
            </div>
            <div>
              <label htmlFor="tr-note" className="mb-1.5 block text-xs font-medium text-ink">Note</label>
              <Input id="tr-note" value={trNote} onChange={(e) => setTrNote(e.target.value)} placeholder="Optional" maxLength={400} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setTransferOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !trFromId || !trToId || !trAmount}>{saving ? 'Saving…' : 'Record transfer'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={budgetOpen} onOpenChange={setBudgetOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set monthly budget ({activeYear})</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleUpsertBudget(e)} className="space-y-4">
            <div>
              <label htmlFor="bg-cat" className="mb-1.5 block text-xs font-medium text-ink">Expense category</label>
              <select id="bg-cat" value={bgCategoryId} onChange={(e) => setBgCategoryId(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                <option value="">Select category…</option>
                {expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bg-cur" className="mb-1.5 block text-xs font-medium text-ink">Currency</label>
                <select id="bg-cur" value={bgCurrency} onChange={(e) => setBgCurrency(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="bg-lim" className="mb-1.5 block text-xs font-medium text-ink">Monthly limit</label>
                <Input
                  id="bg-lim"
                  type="number"
                  step={currencyInputStep(bgCurrency)}
                  min={currencyInputStep(bgCurrency)}
                  value={bgLimit}
                  onChange={(e) => setBgLimit(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setBudgetOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !bgCategoryId || !bgLimit}>{saving ? 'Saving…' : 'Save budget'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
