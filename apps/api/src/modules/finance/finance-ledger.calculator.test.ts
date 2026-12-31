import { describe, expect, it } from 'vitest';
import { computeAccountBalanceMinor, computeCurrencySummaries } from './finance-ledger.calculator';

describe('finance-ledger.calculator', () => {
  it('computes exact BigInt INR paise account balances without float drift', () => {
    const balance = computeAccountBalanceMinor(10000000n, [
      { direction: 1, amountMinor: 12500000n },
      { direction: -1, amountMinor: 245050n },
      { direction: -1, amountMinor: 10n },
    ]);
    expect(balance).toBe(22254940n);
  });

  it('excludes paired transfers and never sums mixed currencies together', () => {
    const summaries = computeCurrencySummaries([
      { txType: 'INCOME', direction: 1, amountMinor: 12500000n, currency: 'INR', categoryId: 'sal' },
      { txType: 'EXPENSE', direction: -1, amountMinor: 2800000n, currency: 'INR', categoryId: 'rent' },
      { txType: 'EXPENSE', direction: -1, amountMinor: 450000n, currency: 'INR', categoryId: 'food' },
      { txType: 'TRANSFER', direction: -1, amountMinor: 3000000n, currency: 'INR', categoryId: null },
      { txType: 'TRANSFER', direction: 1, amountMinor: 3000000n, currency: 'INR', categoryId: null },
      { txType: 'EXPENSE', direction: -1, amountMinor: 2500n, currency: 'USD', categoryId: 'saas' },
    ]);

    expect(summaries).toHaveLength(2);
    const inr = summaries.find((s) => s.currency === 'INR')!;
    expect(inr.incomeMinor).toBe('12500000');
    expect(inr.expenseMinor).toBe('3250000');
    expect(inr.netCashflowMinor).toBe('9250000');
    expect(inr.savingsRatePct).toBe(74);
    expect(inr.transactionCount).toBe(3); // transfers excluded
    expect(inr.byCategory[0]).toEqual({ categoryId: 'rent', expenseMinor: '2800000' });

    const usd = summaries.find((s) => s.currency === 'USD')!;
    expect(usd.incomeMinor).toBe('0');
    expect(usd.expenseMinor).toBe('2500');
    expect(usd.savingsRatePct).toBeNull();
  });
});
