import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccountingSettingsService } from './accounting-settings.service';
import { JournalService } from './journal.service';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto } from './dto/create-expense.dto';

const EXPENSE_LIST_INCLUDE = {
  account: { select: { id: true, accountCode: true, accountName: true } },
  branch: { select: { id: true, code: true, name: true } },
} as const;

const EXPENSE_DETAIL_INCLUDE = {
  account: { select: { id: true, accountCode: true, accountName: true } },
  branch: { select: { id: true, code: true, name: true } },
  company: { select: { id: true, code: true, name: true } },
} as const;

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journalService: JournalService,
    private readonly accountingSettings: AccountingSettingsService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateExpenseDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.chartOfAccount.findFirst({
        where: { id: dto.accountId, companyId, isActive: true, isHeader: false },
      });
      if (!account) {
        throw new AppException('INVALID_REFERENCE', 'Account does not belong to this company or is not usable', 400);
      }

      if (dto.branchId) {
        const branch = await tx.branch.findFirst({ where: { id: dto.branchId, companyId, status: 'active' } });
        if (!branch) {
          throw new AppException('INVALID_REFERENCE', 'Branch does not belong to the active company', 400);
        }
      }

      const amount = toDecimal(dto.amount);
      if (amount.lte(0)) {
        throw new AppException('INVALID_AMOUNT', 'Expense amount must be greater than zero', 422);
      }

      const expenseNumber = await this.docNumbers.next(tx, companyId, 'EX');
      const expense = await tx.expense.create({
        data: {
          companyId,
          branchId: dto.branchId ?? null,
          accountId: dto.accountId,
          expenseNumber,
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : undefined,
          description: dto.description,
          amount,
          status: 'draft',
          createdBy: userId,
        },
        include: EXPENSE_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'expenses',
        recordId: expense.id,
        action: 'insert',
        newData: { expenseNumber, amount: dto.amount, status: 'draft' },
      });

      return expense;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.ExpenseWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { expenseNumber: { contains: search, mode: 'insensitive' as const } },
              { description: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'expense', { expenseNumber: 'desc' }),
        ...pageParams(pagination),
        include: EXPENSE_LIST_INCLUDE,
      }),
      this.prisma.expense.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const expense = await this.prisma.expense.findFirst({
      where: { id, companyId },
      include: EXPENSE_DETAIL_INCLUDE,
    });
    if (!expense) {
      throw new AppException('NOT_FOUND', 'Expense not found', 404);
    }
    return expense;
  }

  async post(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /expenses/${id}/post`, idempotencyKey);
      }

      const expense = await tx.expense.findFirst({ where: { id, companyId } });
      if (!expense) {
        throw new AppException('NOT_FOUND', 'Expense not found', 404);
      }
      assertTransition('expense', expense.status, 'posted');

      const cashAccountId = await this.accountingSettings.requireAccount(companyId, 'cashAccountId', tx);

      await this.journalService.postJournal(tx, {
        companyId,
        date: expense.expenseDate,
        description: `Expense ${expense.expenseNumber} — ${expense.description}`,
        referenceType: 'expense',
        referenceId: expense.id,
        createdBy: userId,
        lines: [
          { accountId: expense.accountId, debit: expense.amount.toString() },
          { accountId: cashAccountId, credit: expense.amount.toString() },
        ],
      });

      const posted = await tx.expense.update({
        where: { id },
        data: { status: 'posted' },
        include: EXPENSE_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /expenses/${id}/post`, idempotencyKey);
      }

      return posted;
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'expenses',
      recordId: id,
      action: 'update',
      newData: { status: 'posted' },
    });
    return result;
  }

  async void(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /expenses/${id}/void`, idempotencyKey);
      }

      const expense = await tx.expense.findFirst({ where: { id, companyId } });
      if (!expense) {
        throw new AppException('NOT_FOUND', 'Expense not found', 404);
      }
      assertTransition('expense', expense.status, 'void');

      const journal = await tx.journalEntry.findFirst({
        where: { companyId, referenceType: 'expense', referenceId: id, status: 'posted' },
      });

      if (journal) {
        await this.journalService.postReversal(tx, journal.id, companyId, userId);
      }

      const voided = await tx.expense.update({
        where: { id },
        data: { status: 'void' },
        include: EXPENSE_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /expenses/${id}/void`, idempotencyKey);
      }

      return voided;
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'expenses',
      recordId: id,
      action: 'update',
      newData: { status: 'void' },
    });
    return result;
  }
}