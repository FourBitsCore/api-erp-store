import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateBranchDto, userId: string) {
    const branch = await this.prisma.branch.create({ data: { ...dto, companyId } });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'branches',
      recordId: branch.id,
      action: 'insert',
      newData: { code: branch.code, name: branch.name },
    });
    return branch;
  }

  async list(companyId: string) {
    return this.prisma.branch.findMany({
      where: { companyId },
      orderBy: { code: 'asc' },
    });
  }

  async findOne(id: string, companyId: string) {
    const branch = await this.prisma.branch.findFirst({ where: { id, companyId } });
    if (!branch) {
      throw new AppException('NOT_FOUND', 'Branch not found', 404);
    }
    return branch;
  }

  async update(id: string, companyId: string, dto: UpdateBranchDto, userId: string) {
    const branch = await this.findOne(id, companyId);
    const updated = await this.prisma.branch.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
      },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'branches',
      recordId: id,
      action: 'update',
      oldData: { name: branch.name },
      newData: { name: updated.name },
    });
    return updated;
  }

  async deactivate(id: string, companyId: string, userId: string) {
    await this.findOne(id, companyId);
    const updated = await this.prisma.branch.update({
      where: { id },
      data: { status: 'inactive' },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'branches',
      recordId: id,
      action: 'update',
      oldData: { status: 'active' },
      newData: { status: updated.status },
    });
    return updated;
  }
}
