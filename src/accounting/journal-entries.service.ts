import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { assertTransition } from '../common/state-machine/state-machine';
import { DocNumberService } from '../common/services/doc-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJournalEntryDto } from './dto/create-journal-entry.dto';
import { JournalService } from './journal.service';
import { validateBalancedLines } from './utils/validate-balanced';

@Injectable()
export class JournalEntriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journalService: JournalService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateJournalEntryDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      validateBalancedLines(dto.lines);
      const accounts = await tx.chartOfAccount.findMany({
        where: { companyId, id: { in: dto.lines.map((line) => line.accountId) }, isActive: true, isHeader: false },
      });
      if (accounts.length !== new Set(dto.lines.map((line) => line.accountId)).size) {
        throw new AppException('INVALID_JOURNAL_LINE', 'One or more accounts are not usable in this company', 422);
      }

      const journalDate = new Date(dto.journalDate);
      const period = await this.journalService.resolveOpenPeriod(tx, companyId, journalDate);
      const journalNumber = await this.docNumbers.next(tx, companyId, 'JE');

      const entry = await tx.journalEntry.create({
        data: {
          companyId,
          fiscalPeriodId: period.id,
          journalNumber,
          journalDate,
          description: dto.description,
          referenceType: dto.referenceType,
          referenceId: dto.referenceId,
          status: 'draft',
          createdBy: userId,
          lines: {
            create: dto.lines.map((line) => ({
              accountId: line.accountId,
              debit: line.debit !== undefined ? toDecimal(line.debit) : toDecimal(0),
              credit: line.credit !== undefined ? toDecimal(line.credit) : toDecimal(0),
              description: line.description,
              customerId: line.customerId,
              supplierId: line.supplierId,
            })),
          },
        },
        include: { lines: true },
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'journal_entries',
        recordId: entry.id,
        action: 'insert',
        newData: { journalNumber, status: 'draft' },
      });
      return entry;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, from?: string, to?: string) {
    const where = {
      companyId,
      ...(status ? { status } : {}),
      ...(from || to
        ? {
            journalDate: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.journalEntry.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'journalEntry', { journalNumber: 'desc' }),
        ...pageParams(pagination),
        include: { fiscalPeriod: true, _count: { select: { lines: true } } },
      }),
      this.prisma.journalEntry.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const entry = await this.prisma.journalEntry.findFirst({
      where: { id, companyId },
      include: { lines: { include: { account: true } }, fiscalPeriod: true },
    });
    if (!entry) {
      throw new AppException('NOT_FOUND', 'Journal entry not found', 404);
    }
    return entry;
  }

  async post(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, 'POST /journal-entries/' + id + '/post', idempotencyKey);
      }

      const entry = await tx.journalEntry.findFirst({ where: { id, companyId }, include: { lines: true } });
      if (!entry) {
        throw new AppException('NOT_FOUND', 'Journal entry not found', 404);
      }
      assertTransition('journal_entry', entry.status, 'posted');
      await this.journalService.resolveOpenPeriod(tx, companyId, entry.journalDate);

      const updated = await tx.journalEntry.update({
        where: { id },
        data: { status: 'posted' },
        include: { lines: true },
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, 'POST /journal-entries/' + id + '/post', idempotencyKey);
      }
      return updated;
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'journal_entries',
      recordId: id,
      action: 'update',
      newData: { status: 'posted' },
    });
    return result;
  }

  async void(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, 'POST /journal-entries/' + id + '/void', idempotencyKey);
      }
      const reversal = await this.journalService.postReversal(tx, id, companyId, userId);
      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, 'POST /journal-entries/' + id + '/void', idempotencyKey);
      }
      return reversal;
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'journal_entries',
      recordId: id,
      action: 'update',
      newData: { status: 'void', reversalId: result.id },
    });
    return result;
  }
}
