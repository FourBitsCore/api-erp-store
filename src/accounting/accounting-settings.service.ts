import { Injectable } from '@nestjs/common';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';
import { UpdateAccountingSettingsDto } from './dto/update-accounting-settings.dto';

export type AccountSettingKey =
  | 'arAccountId'
  | 'apAccountId'
  | 'revenueAccountId'
  | 'taxAccountId'
  | 'cogsAccountId'
  | 'inventoryAccountId'
  | 'cashAccountId'
  | 'grIrAccountId';

@Injectable()
export class AccountingSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(companyId: string) {
    let settings = await this.prisma.companyAccountSetting.findUnique({
      where: { companyId },
      include: {
        arAccount: true,
        apAccount: true,
        revenueAccount: true,
        taxAccount: true,
        cogsAccount: true,
        inventoryAccount: true,
        cashAccount: true,
        grIrAccount: true,
      },
    });
    if (!settings) {
      settings = await this.prisma.companyAccountSetting.create({
        data: { companyId },
        include: {
          arAccount: true,
          apAccount: true,
          revenueAccount: true,
          taxAccount: true,
          cogsAccount: true,
          inventoryAccount: true,
          cashAccount: true,
          grIrAccount: true,
        },
      });
    }
    return settings;
  }

  async update(companyId: string, dto: UpdateAccountingSettingsDto) {
    await this.get(companyId);
    const accountIds = Object.values(dto).filter((value): value is string => Boolean(value));
    if (accountIds.length > 0) {
      const accounts = await this.prisma.chartOfAccount.findMany({
        where: { companyId, id: { in: accountIds }, isActive: true, isHeader: false },
      });
      if (accounts.length !== new Set(accountIds).size) {
        throw new AppException(
          'INVALID_REFERENCE',
          'One or more accounts do not exist, are headers, or are inactive in this company',
          400,
        );
      }
    }
    return this.prisma.companyAccountSetting.update({
      where: { companyId },
      data: dto,
      include: {
        arAccount: true,
        apAccount: true,
        revenueAccount: true,
        taxAccount: true,
        cogsAccount: true,
        inventoryAccount: true,
        cashAccount: true,
        grIrAccount: true,
      },
    });
  }

  async requireAccount(companyId: string, key: AccountSettingKey, tx?: Tx): Promise<string> {
    const client = tx ?? this.prisma;
    const settings = await client.companyAccountSetting.findUnique({ where: { companyId } });
    const accountId = settings?.[key];
    if (!accountId) {
      throw new AppException(
        'ACCOUNT_MAPPING_MISSING',
        `Company accounting setting ${key} is not configured`,
        422,
        { setting: key },
      );
    }
    return accountId;
  }
}
