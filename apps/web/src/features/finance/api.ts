import type { LocalDateString } from '@life-tracker/shared-types';
import { apiPaginated, apiRequest, buildQuery } from '@/lib/api-client';

export interface FinanceAccountDto {
  id: string;
  name: string;
  accountType: string;
  currency: string;
  openingBalanceMinor: string;
  balanceMinor: string;
  isArchived: boolean;
}

export interface FinanceCategoryDto {
  id: string;
  name: string;
  kind: 'INCOME' | 'EXPENSE';
}

export interface FinanceTxDto {
  id: string;
  txDate: LocalDateString;
  txType: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  direction: number;
  amountMinor: string;
  currency: string;
  payee: string | null;
  note: string | null;
  transferGroupId: string | null;
  account: { id: string; name: string; currency: string };
  category: { id: string; name: string; kind: string } | null;
}

export interface FinanceBudgetDto {
  id: string;
  categoryId: string;
  year: number;
  month: number;
  currency: string;
  limitMinor: string;
  spentMinor: string;
  remainingMinor: string;
  pctUsed: number;
  category: { id: string; name: string };
}

export interface FinanceSummaryDto {
  year: number;
  month: number | null;
  currencies: Array<{
    currency: string;
    incomeMinor: string;
    expenseMinor: string;
    netCashflowMinor: string;
    savingsRatePct: number | null;
    transactionCount: number;
  }>;
  note: string;
}

export const financeApi = {
  listAccounts() {
    return apiRequest<FinanceAccountDto[]>('/finance/accounts');
  },
  createAccount(body: {
    name: string;
    accountType: 'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT_CARD' | 'INVESTMENT' | 'WALLET' | 'OTHER';
    currency: string;
    openingBalanceMinor?: number;
  }) {
    return apiRequest<FinanceAccountDto>('/finance/accounts', { method: 'POST', body });
  },
  updateAccount(id: string, body: { name?: string; isArchived?: boolean }) {
    return apiRequest<FinanceAccountDto>(`/finance/accounts/${id}`, { method: 'PATCH', body });
  },
  listCategories() {
    return apiRequest<FinanceCategoryDto[]>('/finance/categories');
  },
  createCategory(body: { name: string; kind: 'INCOME' | 'EXPENSE' }) {
    return apiRequest<FinanceCategoryDto>('/finance/categories', { method: 'POST', body });
  },
  listTransactions(params?: {
    from?: LocalDateString;
    to?: LocalDateString;
    currency?: string;
    cursor?: string;
    limit?: number;
  }) {
    return apiPaginated<FinanceTxDto>(`/finance/transactions${buildQuery(params ?? {})}`);
  },
  createTransaction(body: {
    accountId: string;
    categoryId: string;
    txType: 'INCOME' | 'EXPENSE';
    amountMinor: number;
    txDate: LocalDateString;
    payee?: string | null;
    note?: string | null;
  }) {
    return apiRequest<FinanceTxDto>('/finance/transactions', { method: 'POST', body });
  },
  deleteTransaction(id: string) {
    return apiRequest(`/finance/transactions/${id}`, { method: 'DELETE' });
  },
  listBudgets(year: number, month: number) {
    return apiRequest<FinanceBudgetDto[]>(`/finance/budgets${buildQuery({ year, month })}`);
  },
  upsertBudget(body: {
    categoryId: string;
    year: number;
    month: number;
    currency: string;
    limitMinor: number;
  }) {
    return apiRequest<FinanceBudgetDto>('/finance/budgets', { method: 'PUT', body });
  },
  deleteBudget(id: string) {
    return apiRequest(`/finance/budgets/${id}`, { method: 'DELETE' });
  },
  summary(year: number, month?: number) {
    return apiRequest<FinanceSummaryDto>(`/finance/summary${buildQuery({ year, month })}`);
  },
  createTransfer(body: { fromAccountId: string; toAccountId: string; amountMinor: number; txDate: LocalDateString; note?: string }) {
    return apiRequest('/finance/transfers', { method: 'POST', body });
  },
  deleteTransfer(transferGroupId: string) {
    return apiRequest(`/finance/transfers/${transferGroupId}`, { method: 'DELETE' });
  },
};
