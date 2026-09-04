import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCashAccountDto } from './dto/create-cash-account.dto';

@Injectable()
export class CashAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateCashAccountDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.chartOfAccount.findFirst({
        where: { id: dto.accountId, companyId, isActive: true, isHeader: false },
      });
      if (!account) {
        throw new AppException('INVALID_REFERENCE', 'Account does not belong to this company or is not usable', 400);
      }

      const existing = await tx.cashAccount.findFirst({
        where: { companyId, code: dto.code },
      });
      if (existing) {
        throw new AppException('DUPLICATE', 'Cash account with this code already exists', 409, { cashAccountId: existing.id });
      }

      const cashAccount = await tx.cashAccount.create({
        data: {
          companyId,
          accountId: dto.accountId,
          code: dto.code,
          name: dto.name,
          accountType: dto.accountType,
        },
        include: { account: { select: { id: true, accountCode: true, accountName: true } } },
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'cash_accounts',
        recordId: cashAccount.id,
        action: 'insert',
        newData: { code: cashAccount.code, name: cashAccount.name },
      });
      return cashAccount;
    });
  }

  async list(companyId: string, pagination: PaginationDto, search?: string) {
    const where: Prisma.CashAccountWhereInput = {
      companyId,
      ...(search
        ? {
            OR: [
              { code: { contains: search, mode: 'insensitive' as const } },
              { name: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.cashAccount.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'cashAccount', { code: 'asc' }),
        ...pageParams(pagination),
        include: { account: { select: { id: true, accountCode: true, accountName: true } } },
      }),
      this.prisma.cashAccount.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const cashAccount = await this.prisma.cashAccount.findFirst({
      where: { id, companyId },
      include: { account: { select: { id: true, accountCode: true, accountName: true } } },
    });
    if (!cashAccount) {
      throw new AppException('NOT_FOUND', 'Cash account not found', 404);
    }
    return cashAccount;
  }
}