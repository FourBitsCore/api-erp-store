import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';

@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateCompanyDto, actorId: string) {
    const company = await this.prisma.company.create({ data: dto });

    await this.prisma.userCompany.upsert({
      where: { userId_companyId: { userId: actorId, companyId: company.id } },
      update: {},
      create: { userId: actorId, companyId: company.id, isDefault: true },
    });

    const adminRole = await this.prisma.role.findUnique({ where: { code: 'ADMIN' } });
    if (adminRole) {
      await this.prisma.userRole.upsert({
        where: {
          userId_roleId_companyId: { userId: actorId, roleId: adminRole.id, companyId: company.id },
        },
        update: {},
        create: { userId: actorId, roleId: adminRole.id, companyId: company.id },
      });
    }

    await this.prisma.companyAccountSetting.create({ data: { companyId: company.id } }).catch(() => undefined);
    await this.audit.log({
      companyId: company.id,
      userId: actorId,
      tableName: 'companies',
      recordId: company.id,
      action: 'insert',
      newData: { code: company.code, name: company.name },
    });
    return company;
  }

  async listForUser(userId: string) {
    const memberships = await this.prisma.userCompany.findMany({
      where: { userId },
      include: { company: true },
    });
    return memberships
      .map((membership) => membership.company)
      .filter((company) => company.status === 'active');
  }

  async findOne(id: string, userId: string) {
    const membership = await this.prisma.userCompany.findFirst({
      where: { userId, companyId: id },
      include: { company: true },
    });
    if (!membership) {
      throw new AppException('NOT_FOUND', 'Company not found', 404);
    }
    return membership.company;
  }

  async update(id: string, dto: UpdateCompanyDto, userId: string) {
    const company = await this.prisma.company.findUnique({ where: { id } });
    if (!company) {
      throw new AppException('NOT_FOUND', 'Company not found', 404);
    }
    const updated = await this.prisma.company.update({
      where: { id },
      data: {
        name: dto.name,
        legalName: dto.legalName,
        taxNumber: dto.taxNumber,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
      },
    });
    await this.audit.log({
      companyId: id,
      userId,
      tableName: 'companies',
      recordId: id,
      action: 'update',
      oldData: { name: company.name },
      newData: { name: updated.name },
    });
    return updated;
  }

  async deactivate(id: string, userId: string) {
    const company = await this.prisma.company.findUnique({ where: { id } });
    if (!company) {
      throw new AppException('NOT_FOUND', 'Company not found', 404);
    }
    const updated = await this.prisma.company.update({
      where: { id },
      data: { status: 'inactive' },
    });
    await this.audit.log({
      companyId: id,
      userId,
      tableName: 'companies',
      recordId: id,
      action: 'update',
      oldData: { status: company.status },
      newData: { status: updated.status },
    });
    return updated;
  }
}
