import { Injectable } from '@nestjs/common';
import { Tx } from '../../prisma/tx';

@Injectable()
export class DocNumberService {
  async next(tx: Tx, companyId: string, docType: string): Promise<string> {
    const year = new Date().getUTCFullYear();
    const lockKey = `${companyId}:${docType}:${year}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const sequence = await tx.documentSequence.upsert({
      where: {
        companyId_docType_year: { companyId, docType, year },
      },
      create: { companyId, docType, year, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });

    return `${docType}-${year}-${String(sequence.lastNumber).padStart(5, '0')}`;
  }
}
