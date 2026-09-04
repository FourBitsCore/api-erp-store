import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { toDecimal } from '../common/validators/money';
import { CreateTaxDto } from './dto/create-tax.dto';
import { ListTaxesDto } from './dto/list-taxes.dto';
import { UpdateTaxDto } from './dto/update-tax.dto';

@Injectable()
export class TaxesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateTaxDto, ctx: AuthContext) {
    const tax = await this.prisma.tax.create({
      data: {
        companyId: ctx.companyId,
        code: dto.code,
        name: dto.name,
        rate: toDecimal(dto.rate),
        isInclusive: dto.isInclusive ?? false,
      },
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'taxes',
      recordId: tax.id,
      action: 'insert',
      newData: { code: tax.code, name: tax.name, rate: tax.rate.toString() },
    });
    return tax;
  }

  async list(dto: ListTaxesDto, ctx: AuthContext) {
    const where: Prisma.TaxWhereInput = {
      companyId: ctx.companyId,
      ...(dto.status ? { status: dto.status } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.tax.findMany({
        where,
        orderBy: buildSafeOrderBy(dto.sort, 'tax', { code: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.tax.count({ where }),
    ]);
    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string, ctx: AuthContext) {
    const tax = await this.prisma.tax.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!tax) {
      throw new AppException('NOT_FOUND', 'Tax not found', 404);
    }
    return tax;
  }

  async update(id: string, dto: UpdateTaxDto, ctx: AuthContext) {
    const tax = await this.findOne(id, ctx);
    const updated = await this.prisma.tax.update({
      where: { id },
      data: {
        name: dto.name,
        rate: dto.rate !== undefined ? toDecimal(dto.rate) : undefined,
        isInclusive: dto.isInclusive,
        status: dto.status,
      },
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'taxes',
      recordId: id,
      action: 'update',
      oldData: { name: tax.name, rate: tax.rate.toString(), status: tax.status },
      newData: {
        name: updated.name,
        rate: updated.rate.toString(),
        status: updated.status,
      },
    });
    return updated;
  }
}
