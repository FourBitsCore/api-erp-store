import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type AuditAction = 'insert' | 'update' | 'delete' | 'login' | 'deactivate';

export interface AuditInput {
  companyId?: string | null;
  userId?: string | null;
  tableName: string;
  recordId?: string | null;
  action: AuditAction;
  oldData?: unknown;
  newData?: unknown;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          companyId: input.companyId ?? null,
          userId: input.userId ?? null,
          tableName: input.tableName,
          recordId: input.recordId ?? null,
          action: input.action,
          oldData: (input.oldData ?? undefined) as never,
          newData: (input.newData ?? undefined) as never,
          ipAddress: input.ipAddress ?? null,
        },
      });
    } catch {
      // Audit must never break the main flow; failures surface via logs/monitoring.
    }
  }
}
