import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateCustomerDto, userId: string) {
    const customer = await this.prisma.customer.create({
      data: {
        code: dto.code,
        name: dto.name,
        taxNumber: dto.taxNumber,
        email: dto.email,
        phone: dto.phone,
        address: dto.address,
        creditLimit: toDecimal(dto.creditLimit ?? '0'),
        companyId,
      },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'customers',
      recordId: customer.id,
      action: 'insert',
      newData: { code: customer.code, name: customer.name, creditLimit: customer.creditLimit.toString() },
    });
    return customer;
  }

  async list(companyId: string, pagination: PaginationDto, search?: string, status?: string) {
    const where: Prisma.CustomerWhereInput = {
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
      this.prisma.customer.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'customer', { code: 'asc' }),
        ...pageParams(pagination),
      }),
      this.prisma.customer.count({ where }),
    ]);

    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id, companyId } });
    if (!customer) {
      throw new AppException('NOT_FOUND', 'Customer not found', 404);
    }
    return customer;
  }

  async update(id: string, companyId: string, dto: UpdateCustomerDto, userId: string) {
    const customer = await this.findOne(id, companyId);
    if (customer.status === 'inactive') {
      throw new AppException('CUSTOMER_INACTIVE', 'Cannot update an inactive customer', 422);
    }

    const data: Prisma.CustomerUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.taxNumber !== undefined) data.taxNumber = dto.taxNumber;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.creditLimit !== undefined) data.creditLimit = toDecimal(dto.creditLimit);

    const updated = await this.prisma.customer.update({ where: { id }, data });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'customers',
      recordId: id,
      action: 'update',
      oldData: { name: customer.name, creditLimit: customer.creditLimit.toString() },
      newData: { name: updated.name, creditLimit: updated.creditLimit.toString() },
    });
    return updated;
  }

  async deactivate(id: string, companyId: string, userId: string) {
    const customer = await this.findOne(id, companyId);
    const updated = await this.prisma.customer.update({
      where: { id },
      data: { status: 'inactive' },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'customers',
      recordId: id,
      action: 'update',
      oldData: { status: customer.status },
      newData: { status: updated.status },
    });
    return updated;
  }
}
