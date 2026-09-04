import { Injectable } from '@nestjs/common';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateAccountDto) {
    if (dto.parentId) {
      const parent = await this.prisma.chartOfAccount.findFirst({
        where: { id: dto.parentId, companyId },
      });
      if (!parent) {
        throw new AppException('INVALID_REFERENCE', 'Parent account does not belong to this company', 400);
      }
    }
    return this.prisma.chartOfAccount.create({
      data: {
        companyId,
        accountCode: dto.accountCode,
        accountName: dto.accountName,
        accountType: dto.accountType,
        parentId: dto.parentId,
        isHeader: dto.isHeader ?? false,
      },
    });
  }

  async list(companyId: string, type?: string, activeOnly?: boolean) {
    return this.prisma.chartOfAccount.findMany({
      where: {
        companyId,
        ...(type ? { accountType: type } : {}),
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: { accountCode: 'asc' },
    });
  }

  async findOne(id: string, companyId: string) {
    const account = await this.prisma.chartOfAccount.findFirst({ where: { id, companyId } });
    if (!account) {
      throw new AppException('NOT_FOUND', 'Account not found', 404);
    }
    return account;
  }

  async update(id: string, companyId: string, dto: UpdateAccountDto) {
    await this.findOne(id, companyId);
    if (dto.parentId) {
      if (dto.parentId === id) {
        throw new AppException('INVALID_REFERENCE', 'Account cannot be its own parent', 400);
      }
      const parent = await this.prisma.chartOfAccount.findFirst({
        where: { id: dto.parentId, companyId },
      });
      if (!parent) {
        throw new AppException('INVALID_REFERENCE', 'Parent account does not belong to this company', 400);
      }
    }
    return this.prisma.chartOfAccount.update({
      where: { id },
      data: {
        accountName: dto.accountName,
        parentId: dto.parentId,
        isActive: dto.isActive,
      },
    });
  }
}
