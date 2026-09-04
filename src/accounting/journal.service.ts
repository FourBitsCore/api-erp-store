import { Injectable } from '@nestjs/common';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { toDecimal } from '../common/validators/money';
import { Tx } from '../prisma/tx';
import { JournalLineDto } from './dto/journal-line.dto';
import { validateBalancedLines } from './utils/validate-balanced';

export interface JournalLineInput {
  accountId: string;
  debit?: string | number;
  credit?: string | number;
  description?: string;
  customerId?: string;
  supplierId?: string;
}

export interface PostJournalInput {
  companyId: string;
  date: Date | string;
  description?: string;
  referenceType?: string;
  referenceId?: string;
  lines: JournalLineInput[];
  createdBy?: string;
}

@Injectable()
export class JournalService {
  constructor(private readonly docNumbers: DocNumberService) {}

  async resolveOpenPeriod(tx: Tx, companyId: string, date: Date | string) {
    const when = typeof date === 'string' ? new Date(date) : date;
    const period = await tx.fiscalPeriod.findFirst({
      where: { companyId, startDate: { lte: when }, endDate: { gte: when } },
    });
    if (!period) {
      throw new AppException('NO_FISCAL_PERIOD', 'No fiscal period covers the journal date', 422, { date: when.toISOString().slice(0, 10) });
    }
    if (period.status !== 'open') {
      throw new AppException('PERIOD_CLOSED', 'Fiscal period is closed for posting', 422, { period: period.name });
    }
    return period;
  }

  async postJournal(tx: Tx, input: PostJournalInput) {
    validateBalancedLines(input.lines);

    const accounts = await tx.chartOfAccount.findMany({
      where: { companyId: input.companyId, id: { in: input.lines.map((line) => line.accountId) } },
    });
    const accountMap = new Map(accounts.map((account) => [account.id, account]));
    for (const line of input.lines) {
      const account = accountMap.get(line.accountId);
      if (!account || !account.isActive || account.isHeader) {
        throw new AppException('INVALID_JOURNAL_LINE', `Account ${line.accountId} is not usable in this company`, 422);
      }
    }

    const when = typeof input.date === 'string' ? new Date(input.date) : input.date;
    const period = await this.resolveOpenPeriod(tx, input.companyId, when);
    const journalNumber = await this.docNumbers.next(tx, input.companyId, 'JE');

    return tx.journalEntry.create({
      data: {
        companyId: input.companyId,
        fiscalPeriodId: period.id,
        journalNumber,
        journalDate: when,
        description: input.description,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        status: 'posted',
        createdBy: input.createdBy,
        lines: {
          create: input.lines.map((line) => ({
            accountId: line.accountId,
            debit: line.debit !== undefined && line.debit !== null ? toDecimal(line.debit) : toDecimal(0),
            credit: line.credit !== undefined && line.credit !== null ? toDecimal(line.credit) : toDecimal(0),
            description: line.description,
            customerId: line.customerId,
            supplierId: line.supplierId,
          })),
        },
      },
      include: { lines: true },
    });
  }

  async postReversal(tx: Tx, originalId: string, companyId: string, userId: string) {
    const original = await tx.journalEntry.findFirst({
      where: { id: originalId, companyId },
      include: { lines: true },
    });
    if (!original) {
      throw new AppException('NOT_FOUND', 'Journal entry not found', 404);
    }
    if (original.status !== 'posted') {
      throw new AppException('INVALID_STATE', 'Only posted journals can be reversed', 422);
    }

    const reversal = await this.postJournal(tx, {
      companyId,
      date: original.journalDate,
      description: `Reversal of ${original.journalNumber}`,
      referenceType: 'journal_reversal',
      referenceId: original.id,
      createdBy: userId,
      lines: original.lines.map((line) => ({
        accountId: line.accountId,
        debit: line.credit.toString(),
        credit: line.debit.toString(),
        description: line.description ?? undefined,
        customerId: line.customerId ?? undefined,
        supplierId: line.supplierId ?? undefined,
      })),
    });

    await tx.journalEntry.update({
      where: { id: original.id },
      data: { status: 'void' },
    });

    return reversal;
  }
}
