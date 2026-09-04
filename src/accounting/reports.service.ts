import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async trialBalance(companyId: string, date?: string) {
    const through = date ? new Date(`${date}T23:59:59Z`) : new Date();
    through.setUTCHours(23, 59, 59, 999);

    const grouped = await this.prisma.journalEntryLine.groupBy({
      by: ['accountId'],
      where: {
        journalEntry: {
          companyId,
          status: 'posted',
          journalDate: { lte: through },
        },
      },
      _sum: { debit: true, credit: true },
    });

    const accountIds = grouped.map((group) => group.accountId);
    const accounts = await this.prisma.chartOfAccount.findMany({
      where: { companyId, id: { in: accountIds } },
    });
    const accountMap = new Map(accounts.map((account) => [account.id, account]));

    let totalDebit = new Prisma.Decimal(0);
    let totalCredit = new Prisma.Decimal(0);

    const rows = grouped.map((group) => {
      const account = accountMap.get(group.accountId);
      const debit = group._sum.debit ?? new Prisma.Decimal(0);
      const credit = group._sum.credit ?? new Prisma.Decimal(0);
      totalDebit = totalDebit.plus(debit);
      totalCredit = totalCredit.plus(credit);
      return {
        accountId: group.accountId,
        accountCode: account?.accountCode,
        accountName: account?.accountName,
        accountType: account?.accountType,
        totalDebit: debit.toString(),
        totalCredit: credit.toString(),
        balance: debit.minus(credit).toString(),
      };
    });

    rows.sort((a, b) => (a.accountCode ?? '').localeCompare(b.accountCode ?? ''));

    return {
      asOf: through.toISOString().slice(0, 10),
      rows,
      grandTotalDebit: totalDebit.toString(),
      grandTotalCredit: totalCredit.toString(),
      balanced: totalDebit.equals(totalCredit),
    };
  }

  async generalLedger(companyId: string, accountId: string, from?: string, to?: string) {
    const lines = await this.prisma.journalEntryLine.findMany({
      where: {
        accountId,
        journalEntry: {
          companyId,
          status: 'posted',
          ...(from || to
            ? {
                journalDate: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
                },
              }
            : {}),
        },
      },
      include: {
        account: true,
        journalEntry: { select: { journalNumber: true, journalDate: true, description: true, referenceType: true, referenceId: true } },
      },
      orderBy: { journalEntry: { journalDate: 'asc' } },
    });

    let runningBalance = new Prisma.Decimal(0);
    const rows = lines.map((line) => {
      runningBalance = runningBalance.plus(line.debit).minus(line.credit);
      return {
        journalNumber: line.journalEntry.journalNumber,
        journalDate: line.journalEntry.journalDate,
        description: line.description ?? line.journalEntry.description,
        referenceType: line.journalEntry.referenceType,
        referenceId: line.journalEntry.referenceId,
        debit: line.debit.toString(),
        credit: line.credit.toString(),
        balance: runningBalance.toString(),
      };
    });

    return { accountId, accountCode: lines[0]?.account.accountCode, rows };
  }
}
