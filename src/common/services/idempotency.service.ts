import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { Tx } from '../../prisma/tx';
import { AppException } from '../exceptions/app.exception';

@Injectable()
export class IdempotencyService {
  hashPayload(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload ?? null)).digest('hex');
  }

  async ensure(
    tx: Tx,
    companyId: string,
    key: string,
    endpoint: string,
    requestHash: string,
  ): Promise<void> {
    const existing = await tx.idempotencyKey.findUnique({
      where: { companyId_key: { companyId, key } },
    });
    if (!existing) {
      return;
    }
    if (existing.requestHash !== requestHash) {
      throw new AppException(
        'IDEMPOTENCY_KEY_CONFLICT',
        'Idempotency key was already used with a different payload',
        409,
        { key, endpoint, firstSeenAt: existing.createdAt },
      );
    }
    throw new AppException(
      'IDEMPOTENT_DUPLICATE',
      'Request with this idempotency key was already processed',
      409,
      { key, endpoint, firstSeenAt: existing.createdAt },
    );
  }

  async record(
    tx: Tx,
    companyId: string,
    key: string,
    endpoint: string,
    requestHash?: string,
  ): Promise<void> {
    await tx.idempotencyKey.create({
      data: { companyId, key, endpoint, requestHash },
    });
  }
}
