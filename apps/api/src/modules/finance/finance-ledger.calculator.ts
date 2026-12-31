export interface LedgerTx {
  txType: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  direction: number; // +1 or -1
  amountMinor: bigint;
  currency: string;
  categoryId?: string | null;
}

export interface CurrencySummary {
  currency: string;
  incomeMinor: string;
  expenseMinor: string;
  netCashflowMinor: string;
  savingsRatePct: number | null;
  transactionCount: number;
  byCategory: Array<{ categoryId: string | null; expenseMinor: string }>;
}

/**
 * Computes account balance strictly in BigInt minor units (zero IEEE-754 drift).
 */
export function computeAccountBalanceMinor(
  openingBalanceMinor: bigint,
  txs: Array<{ direction: number; amountMinor: bigint }>,
): bigint {
  let balance = openingBalanceMinor;
  for (const tx of txs) {
    balance += BigInt(tx.direction) * tx.amountMinor;
  }
  return balance;
}

/**
 * Aggregates income/expense/net/savingsRate strictly grouped by ISO-4217 currency.
 * Transfers are ALWAYS excluded from income and expense totals!
 * Monetary values serialize as decimal strings to avoid JS BigInt JSON errors.
 */
export function computeCurrencySummaries(txs: LedgerTx[]): CurrencySummary[] {
  const groups = new Map<
    string,
    {
      income: bigint;
      expense: bigint;
      count: number;
      categories: Map<string, bigint>;
    }
  >();

  for (const tx of txs) {
    if (tx.txType === 'TRANSFER') continue;
    const code = tx.currency.toUpperCase();
    const bucket = groups.get(code) ?? {
      income: 0n,
      expense: 0n,
      count: 0,
      categories: new Map(),
    };
    bucket.count += 1;
    if (tx.txType === 'INCOME') {
      bucket.income += tx.amountMinor;
    } else if (tx.txType === 'EXPENSE') {
      bucket.expense += tx.amountMinor;
      const key = tx.categoryId ?? 'uncategorized';
      bucket.categories.set(key, (bucket.categories.get(key) ?? 0n) + tx.amountMinor);
    }
    groups.set(code, bucket);
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, b]) => {
      const net = b.income - b.expense;
      const savingsRatePct =
        b.income > 0n ? Math.round(Number((net * 10000n) / b.income) / 100) : null;
      return {
        currency,
        incomeMinor: b.income.toString(),
        expenseMinor: b.expense.toString(),
        netCashflowMinor: net.toString(),
        savingsRatePct,
        transactionCount: b.count,
        byCategory: Array.from(b.categories.entries())
          .map(([catKey, amt]) => ({
            categoryId: catKey === 'uncategorized' ? null : catKey,
            expenseMinor: amt.toString(),
          }))
          .sort((a, b2) => {
            const ba = BigInt(a.expenseMinor);
            const bb = BigInt(b2.expenseMinor);
            if (bb > ba) return 1;
            if (bb < ba) return -1;
            return (a.categoryId ?? '').localeCompare(b2.categoryId ?? '');
          }),
      };
    });
}
