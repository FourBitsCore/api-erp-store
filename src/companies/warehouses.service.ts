import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto';

@Injectable()
export class WarehousesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateWarehouseDto, userId: string) {
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, companyId },
      });
      if (!branch) {
        throw new AppException('INVALID_REFERENCE', 'Branch does not belong to active company', 400);
      }
    }

    const warehouse = await this.prisma.warehouse.create({
      data: {
        companyId,
        code: dto.code,
        name: dto.name,
        branchId: dto.branchId,
        address: dto.address,
        locations: { create: { code: 'MAIN', name: 'Main Location' } },
      },
      include: { locations: true },
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'warehouses',
      recordId: warehouse.id,
      action: 'insert',
      newData: { code: warehouse.code, name: warehouse.name },
    });
    return warehouse;
  }

  async list(companyId: string) {
    return this.prisma.warehouse.findMany({
      where: { companyId, status: 'active' },
      orderBy: { code: 'asc' },
      include: { locations: { orderBy: { code: 'asc' } }, branch: true },
    });
  }

  async findOne(id: string, companyId: string) {
    const warehouse = await this.prisma.warehouse.findFirst({
      where: { id, companyId },
      include: { locations: true, branch: true },
    });
    if (!warehouse) {
      throw new AppException('NOT_FOUND', 'Warehouse not found', 404);
    }
    return warehouse;
  }

  async update(id: string, companyId: string, dto: UpdateWarehouseDto, userId: string) {
    const warehouse = await this.findOne(id, companyId);
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, companyId },
      });
      if (!branch) {
        throw new AppException('INVALID_REFERENCE', 'Branch does not belong to active company', 400);
      }
    }
    const updated = await this.prisma.warehouse.update({
      where: { id },
      data: { name: dto.name, branchId: dto.branchId, address: dto.address },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'warehouses',
      recordId: id,
      action: 'update',
      oldData: { name: warehouse.name },
      newData: { name: updated.name },
    });
    return updated;
  }

  async deactivate(id: string, companyId: string, userId: string) {
    await this.findOne(id, companyId);
    const updated = await this.prisma.warehouse.update({
      where: { id },
      data: { status: 'inactive' },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'warehouses',
      recordId: id,
      action: 'update',
      oldData: { status: 'active' },
      newData: { status: updated.status },
    });
    return updated;
  }
}
