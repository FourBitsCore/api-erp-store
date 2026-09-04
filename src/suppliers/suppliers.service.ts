import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateSupplierDto, userId: string) {
    const supplier = await this.prisma.supplier.create({
      data: {
        code: dto.code,
        name: dto.name,
        taxNumber: dto.taxNumber,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
        companyId,
      },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'suppliers',
      recordId: supplier.id,
      action: 'insert',
      newData: { code: supplier.code, name: supplier.name },
    });
    return supplier;
  }

  async list(companyId: string, pagination: PaginationDto, search?: string, status?: string) {
    const where: Prisma.SupplierWhereInput = {
      companyId,
      ...(status ? { status } : {}),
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
      this.prisma.supplier.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'supplier', { code: 'asc' }),
        ...pageParams(pagination),
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const supplier = await this.prisma.supplier.findFirst({ where: { id, companyId } });
    if (!supplier) {
      throw new AppException('NOT_FOUND', 'Supplier not found', 404);
    }
    return supplier;
  }

  async update(id: string, companyId: string, dto: UpdateSupplierDto, userId: string) {
    const supplier = await this.findOne(id, companyId);
    if (supplier.status === 'inactive') {
      throw new AppException('SUPPLIER_INACTIVE', 'Cannot update an inactive supplier', 422);
    }

    const data: Prisma.SupplierUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.taxNumber !== undefined) data.taxNumber = dto.taxNumber;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.address !== undefined) data.address = dto.address;

    const updated = await this.prisma.supplier.update({ where: { id }, data });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'suppliers',
      recordId: id,
      action: 'update',
      oldData: { name: supplier.name },
      newData: { name: updated.name },
    });
    return updated;
  }

  async deactivate(id: string, companyId: string, userId: string) {
    const supplier = await this.findOne(id, companyId);
    const updated = await this.prisma.supplier.update({
      where: { id },
      data: { status: 'inactive' },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'suppliers',
      recordId: id,
      action: 'update',
      oldData: { status: supplier.status },
      newData: { status: updated.status },
    });
    return updated;
  }
}
