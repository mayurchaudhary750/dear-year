import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { daysInMonth, formatLocalDate, getTodayInTimezone, isValidLocalDate } from '@life-tracker/shared-types';
import {
  createFinanceAccountSchema,
  createFinanceCategorySchema,
  createFinanceTransferSchema,
  createFinanceTxSchema,
  updateFinanceAccountSchema,
  updateFinanceCategorySchema,
  updateFinanceTxSchema,
  upsertFinanceBudgetSchema,
} from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import {
  clampLimit,
  dbDateToLocalString,
  decodeCursor,
  encodeCursor,
  localStringToDbDate,
} from '../../common/pagination';
import {
  assertYearWritable,
  parseEnumQuery,
  parseMonthQuery,
  parseOptionalStringQuery,
  parseOptionalUuidQuery,
  parseYearQuery,
  UuidParamPipe,
} from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import {
  computeAccountBalanceMinor,
  computeCurrencySummaries,
} from './finance-ledger.calculator';

@ApiTags('finance')
@Controller('finance')
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(private readonly prisma: PrismaService) {}

  private serializeTx(tx: {
    id: string;
    txDate: Date;
    amountMinor: bigint;
    [k: string]: unknown;
  }) {
    return {
      ...tx,
      txDate: dbDateToLocalString(tx.txDate),
      amountMinor: tx.amountMinor.toString(),
    };
  }

  @Get('accounts')
  async listAccounts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('includeArchived') includeArchivedRaw?: unknown,
  ) {
    const includeArchived = parseOptionalStringQuery(includeArchivedRaw, 'includeArchived');
    const accounts = await this.prisma.financeAccount.findMany({
      where: {
        userId: user.id,
        ...(includeArchived === 'true' ? {} : { isArchived: false }),
      },
      include: {
        transactions: { select: { direction: true, amountMinor: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return accounts.map(({ transactions, openingBalanceMinor, ...acc }) => ({
      ...acc,
      openingBalanceMinor: openingBalanceMinor.toString(),
      balanceMinor: computeAccountBalanceMinor(openingBalanceMinor, transactions).toString(),
    }));
  }

  @Post('accounts')
  async createAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createFinanceAccountSchema)) body: z.infer<typeof createFinanceAccountSchema>,
  ) {
    const row = await this.prisma.financeAccount.create({
      data: {
        userId: user.id,
        name: body.name,
        accountType: body.accountType,
        currency: body.currency,
        openingBalanceMinor: BigInt(body.openingBalanceMinor),
        colorToken: body.colorToken,
      },
    });
    return {
      ...row,
      openingBalanceMinor: row.openingBalanceMinor.toString(),
      balanceMinor: row.openingBalanceMinor.toString(),
    };
  }

  @Patch('accounts/:id')
  async updateAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateFinanceAccountSchema)) body: z.infer<typeof updateFinanceAccountSchema>,
  ) {
    const existing = await this.prisma.financeAccount.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Account not found.');
    const row = await this.prisma.financeAccount.update({
      where: { id },
      data: body,
      include: { transactions: { select: { direction: true, amountMinor: true } } },
    });
    const { transactions, openingBalanceMinor, ...acc } = row;
    return {
      ...acc,
      openingBalanceMinor: openingBalanceMinor.toString(),
      balanceMinor: computeAccountBalanceMinor(openingBalanceMinor, transactions).toString(),
    };
  }

  @Get('categories')
  listCategories(@CurrentUser() user: AuthenticatedUser, @Query('kind') kindRaw?: unknown) {
    const kind = parseEnumQuery(kindRaw, ['INCOME', 'EXPENSE'] as const, 'kind');
    return this.prisma.financeCategory.findMany({
      where: {
        userId: user.id,
        ...(kind ? { kind } : {}),
      },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  @Post('categories')
  async createCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createFinanceCategorySchema)) body: z.infer<typeof createFinanceCategorySchema>,
  ) {
    const dup = await this.prisma.financeCategory.findFirst({
      where: { userId: user.id, kind: body.kind, name: { equals: body.name, mode: 'insensitive' } },
    });
    if (dup) throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Category already exists.');
    try {
      return await this.prisma.financeCategory.create({ data: { userId: user.id, ...body } });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Category already exists.');
      }
      throw err;
    }
  }

  @Patch('categories/:id')
  async updateCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateFinanceCategorySchema)) body: z.infer<typeof updateFinanceCategorySchema>,
  ) {
    const existing = await this.prisma.financeCategory.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Category not found.');
    try {
      return await this.prisma.financeCategory.update({ where: { id }, data: body });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Category already exists.');
      }
      throw err;
    }
  }

  @Get('transactions')
  async listTransactions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
    @Query('accountId') accountIdRaw?: unknown,
    @Query('categoryId') categoryIdRaw?: unknown,
    @Query('type') typeRaw?: unknown,
    @Query('currency') currencyRaw?: unknown,
    @Query('q') qRaw?: unknown,
    @Query('cursor') cursorRaw?: unknown,
    @Query('limit') limitRaw?: unknown,
  ) {
    const from = parseOptionalStringQuery(fromRaw, 'from');
    const to = parseOptionalStringQuery(toRaw, 'to');
    const accountId = parseOptionalUuidQuery(accountIdRaw, 'accountId');
    const categoryId = parseOptionalUuidQuery(categoryIdRaw, 'categoryId');
    const type = parseEnumQuery(typeRaw, ['INCOME', 'EXPENSE', 'TRANSFER'] as const, 'type');
    const currency = parseOptionalStringQuery(currencyRaw, 'currency');
    const q = parseOptionalStringQuery(qRaw, 'q');
    const limit = clampLimit(typeof limitRaw === 'string' ? limitRaw : undefined);
    const cursor = decodeCursor(cursorRaw);
    const cursorTime = cursor?.t && !Number.isNaN(Date.parse(cursor.t)) ? new Date(cursor.t) : null;
    const txDateFilter: { gte?: Date; lte?: Date } = {};
    if (from && isValidLocalDate(from)) txDateFilter.gte = localStringToDbDate(from);
    if (to && isValidLocalDate(to)) txDateFilter.lte = localStringToDbDate(to);

    const rows = await this.prisma.financeTransaction.findMany({
      where: {
        userId: user.id,
        ...(accountId ? { accountId } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(type ? { txType: type } : {}),
        ...(currency ? { currency: currency.toUpperCase() } : {}),
        ...(Object.keys(txDateFilter).length > 0 ? { txDate: txDateFilter } : {}),
        ...(q?.trim()
          ? {
              OR: [
                { payee: { contains: q.trim(), mode: 'insensitive' } },
                { note: { contains: q.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(cursor && isValidLocalDate(cursor.d)
          ? {
              OR: cursorTime
                ? [
                    { txDate: { lt: localStringToDbDate(cursor.d) } },
                    { txDate: localStringToDbDate(cursor.d), createdAt: { lt: cursorTime } },
                    { txDate: localStringToDbDate(cursor.d), createdAt: cursorTime, id: { lt: cursor.id } },
                  ]
                : [
                    { txDate: { lt: localStringToDbDate(cursor.d) } },
                    { txDate: localStringToDbDate(cursor.d), id: { lt: cursor.id } },
                  ],
            }
          : {}),
      },
      include: {
        account: { select: { id: true, name: true, currency: true } },
        category: { select: { id: true, name: true, kind: true } },
      },
      orderBy: [{ txDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      data: page.map((t) => this.serializeTx(t)),
      pageInfo: {
        nextCursor:
          hasMore && last
            ? encodeCursor({ d: dbDateToLocalString(last.txDate), id: last.id, t: last.createdAt.toISOString() })
            : null,
        hasMore,
        limit,
      },
    };
  }

  @Post('transactions')
  async createTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createFinanceTxSchema)) body: z.infer<typeof createFinanceTxSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, Number(body.txDate.slice(0, 4)));
    const [account, category] = await Promise.all([
      this.prisma.financeAccount.findFirst({ where: { id: body.accountId, userId: user.id } }),
      this.prisma.financeCategory.findFirst({ where: { id: body.categoryId, userId: user.id } }),
    ]);
    if (!account) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Account not found.');
    if (!category) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Category not found.');
    if (category.kind !== body.txType) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        `Category kind (${category.kind}) does not match transaction type (${body.txType}).`,
      );
    }

    const row = await this.prisma.financeTransaction.create({
      data: {
        userId: user.id,
        accountId: account.id,
        categoryId: category.id,
        txType: body.txType,
        direction: body.txType === 'INCOME' ? 1 : -1,
        amountMinor: BigInt(body.amountMinor),
        currency: account.currency,
        txDate: localStringToDbDate(body.txDate),
        payee: body.payee ?? null,
        note: body.note ?? null,
      },
      include: {
        account: { select: { id: true, name: true, currency: true } },
        category: { select: { id: true, name: true, kind: true } },
      },
    });
    return this.serializeTx(row);
  }

  @Patch('transactions/:id')
  async updateTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateFinanceTxSchema)) body: z.infer<typeof updateFinanceTxSchema>,
  ) {
    const existing = await this.prisma.financeTransaction.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Transaction not found.');
    await assertYearWritable(this.prisma, user.id, Number(dbDateToLocalString(existing.txDate).slice(0, 4)));
    if (body.txDate) await assertYearWritable(this.prisma, user.id, Number(body.txDate.slice(0, 4)));
    if (existing.txType === 'TRANSFER') {
      throw new ApiException(
        'BAD_REQUEST',
        HttpStatus.BAD_REQUEST,
        'Transfers must be replaced via /finance/transfers to preserve paired integrity.',
      );
    }

    let nextCurrency = existing.currency;
    if (body.accountId) {
      const acc = await this.prisma.financeAccount.findFirst({ where: { id: body.accountId, userId: user.id } });
      if (!acc) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Account not found.');
      nextCurrency = acc.currency;
    }

    const nextType = body.txType ?? existing.txType;
    const effectiveCategoryId = body.categoryId !== undefined ? body.categoryId : existing.categoryId;
    if (effectiveCategoryId) {
      const cat = await this.prisma.financeCategory.findFirst({ where: { id: effectiveCategoryId, userId: user.id } });
      if (!cat) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Category not found.');
      if (cat.kind !== nextType) {
        throw new ApiException(
          'VALIDATION_ERROR',
          HttpStatus.UNPROCESSABLE_ENTITY,
          `Category kind (${cat.kind}) must match transaction type (${nextType}).`,
        );
      }
    }

    const row = await this.prisma.financeTransaction.update({
      where: { id },
      data: {
        ...(body.accountId !== undefined ? { accountId: body.accountId, currency: nextCurrency } : {}),
        ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
        ...(body.txType !== undefined ? { txType: nextType, direction: nextType === 'INCOME' ? 1 : -1 } : {}),
        ...(body.amountMinor !== undefined ? { amountMinor: BigInt(body.amountMinor) } : {}),
        ...(body.txDate !== undefined ? { txDate: localStringToDbDate(body.txDate) } : {}),
        ...(body.payee !== undefined ? { payee: body.payee } : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
      include: {
        account: { select: { id: true, name: true, currency: true } },
        category: { select: { id: true, name: true, kind: true } },
      },
    });
    return this.serializeTx(row);
  }

  @Delete('transactions/:id')
  async deleteTransaction(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.financeTransaction.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Transaction not found.');
    await assertYearWritable(this.prisma, user.id, Number(dbDateToLocalString(existing.txDate).slice(0, 4)));
    if (existing.txType === 'TRANSFER') {
      throw new ApiException(
        'BAD_REQUEST',
        HttpStatus.BAD_REQUEST,
        'Delete transfers via DELETE /finance/transfers/:transferGroupId.',
      );
    }
    await this.prisma.financeTransaction.delete({ where: { id } });
    return { deleted: true };
  }

  @Post('transfers')
  async createTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createFinanceTransferSchema)) body: z.infer<typeof createFinanceTransferSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, Number(body.txDate.slice(0, 4)));
    const [fromAcc, toAcc] = await Promise.all([
      this.prisma.financeAccount.findFirst({ where: { id: body.fromAccountId, userId: user.id } }),
      this.prisma.financeAccount.findFirst({ where: { id: body.toAccountId, userId: user.id } }),
    ]);
    if (!fromAcc || !toAcc) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'One or both accounts were not found.');
    }
    if (fromAcc.currency !== toAcc.currency) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'Cross-currency transfers are not enabled in V1.',
      );
    }

    const transferGroupId = randomUUID();
    const dbDate = localStringToDbDate(body.txDate);
    const amountMinor = BigInt(body.amountMinor);

    const [outLeg, inLeg] = await this.prisma.$transaction([
      this.prisma.financeTransaction.create({
        data: {
          userId: user.id,
          accountId: fromAcc.id,
          categoryId: null,
          txType: 'TRANSFER',
          direction: -1,
          amountMinor,
          currency: fromAcc.currency,
          transferGroupId,
          txDate: dbDate,
          payee: `Transfer to ${toAcc.name}`,
          note: body.note ?? null,
        },
      }),
      this.prisma.financeTransaction.create({
        data: {
          userId: user.id,
          accountId: toAcc.id,
          categoryId: null,
          txType: 'TRANSFER',
          direction: 1,
          amountMinor,
          currency: toAcc.currency,
          transferGroupId,
          txDate: dbDate,
          payee: `Transfer from ${fromAcc.name}`,
          note: body.note ?? null,
        },
      }),
    ]);

    return {
      transferGroupId,
      currency: fromAcc.currency,
      amountMinor: amountMinor.toString(),
      txDate: body.txDate,
      outflowTransactionId: outLeg.id,
      inflowTransactionId: inLeg.id,
    };
  }

  @Delete('transfers/:transferGroupId')
  async deleteTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('transferGroupId', UuidParamPipe) transferGroupId: string,
  ) {
    const legs = await this.prisma.financeTransaction.findMany({
      where: { userId: user.id, transferGroupId, txType: 'TRANSFER' },
      select: { txDate: true },
    });
    if (legs.length === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Transfer not found.');
    const years = Array.from(new Set(legs.map((l) => Number(dbDateToLocalString(l.txDate).slice(0, 4)))));
    for (const y of years) {
      await assertYearWritable(this.prisma, user.id, y);
    }
    const res = await this.prisma.financeTransaction.deleteMany({
      where: { userId: user.id, transferGroupId, txType: 'TRANSFER' },
    });
    return { deletedLegs: res.count };
  }

  @Get('budgets')
  async listBudgets(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') yearRaw?: unknown,
    @Query('month') monthRaw?: unknown,
  ) {
    const yearStr = parseOptionalStringQuery(yearRaw, 'year');
    const monthStr = parseOptionalStringQuery(monthRaw, 'month');
    if (!yearStr || !monthStr) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Valid year and month required.');
    }
    const year = parseYearQuery(yearStr, 0);
    const month = parseMonthQuery(monthStr);
    if (!month) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Valid year and month required.');
    }

    const start = localStringToDbDate(formatLocalDate(year, month, 1));
    const end = localStringToDbDate(formatLocalDate(year, month, daysInMonth(year, month)));

    const [budgets, expenses] = await Promise.all([
      this.prisma.financeBudget.findMany({
        where: { userId: user.id, year, month },
        include: { category: { select: { id: true, name: true } } },
      }),
      this.prisma.financeTransaction.findMany({
        where: { userId: user.id, txType: 'EXPENSE', txDate: { gte: start, lte: end } },
        select: { categoryId: true, currency: true, amountMinor: true },
      }),
    ]);

    const spentMap = new Map<string, bigint>();
    for (const tx of expenses) {
      const key = `${tx.categoryId}:${tx.currency}`;
      spentMap.set(key, (spentMap.get(key) ?? 0n) + tx.amountMinor);
    }

    return budgets.map((b) => {
      const spent = spentMap.get(`${b.categoryId}:${b.currency}`) ?? 0n;
      const remaining = b.limitMinor - spent;
      const pctUsed = Math.round(Number((spent * 10000n) / b.limitMinor) / 100);
      return {
        ...b,
        limitMinor: b.limitMinor.toString(),
        spentMinor: spent.toString(),
        remainingMinor: remaining.toString(),
        pctUsed,
      };
    });
  }

  @Put('budgets')
  async upsertBudget(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(upsertFinanceBudgetSchema)) body: z.infer<typeof upsertFinanceBudgetSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, body.year);
    const cat = await this.prisma.financeCategory.findFirst({ where: { id: body.categoryId, userId: user.id } });
    if (!cat) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Category not found.');
    if (cat.kind !== 'EXPENSE') {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'Budgets can only be set on EXPENSE categories.',
      );
    }
    const row = await this.prisma.financeBudget.upsert({
      where: {
        userId_categoryId_year_month_currency: {
          userId: user.id,
          categoryId: body.categoryId,
          year: body.year,
          month: body.month,
          currency: body.currency,
        },
      },
      create: {
        userId: user.id,
        categoryId: body.categoryId,
        year: body.year,
        month: body.month,
        currency: body.currency,
        limitMinor: BigInt(body.limitMinor),
      },
      update: { limitMinor: BigInt(body.limitMinor) },
    });
    return { ...row, limitMinor: row.limitMinor.toString() };
  }

  @Delete('budgets/:id')
  async deleteBudget(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.financeBudget.findFirst({
      where: { id, userId: user.id },
      select: { id: true, year: true },
    });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Budget not found.');
    await assertYearWritable(this.prisma, user.id, existing.year);
    await this.prisma.financeBudget.delete({ where: { id } });
    return { deleted: true };
  }

  @Get('summary')
  async summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') yearStr?: string,
    @Query('month') monthStr?: string,
  ) {
    const fallbackYear = Number(getTodayInTimezone(user.timezone).slice(0, 4));
    const year = parseYearQuery(yearStr, fallbackYear);
    const month = parseMonthQuery(monthStr);
    const start = localStringToDbDate(month ? formatLocalDate(year, month, 1) : `${year}-01-01`);
    const end = localStringToDbDate(
      month ? formatLocalDate(year, month, daysInMonth(year, month)) : `${year}-12-31`,
    );

    const txs = await this.prisma.financeTransaction.findMany({
      where: { userId: user.id, txDate: { gte: start, lte: end } },
      select: { txType: true, direction: true, amountMinor: true, currency: true, categoryId: true },
    });

    return {
      year,
      month,
      currencies: computeCurrencySummaries(txs),
      note: 'Amounts are integer minor units grouped strictly per ISO-4217 currency. Transfers are excluded.',
    };
  }
}
