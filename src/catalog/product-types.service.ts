import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductTypeDto } from './dto/create-product-type.dto';
import { ListProductTypesDto } from './dto/list-product-types.dto';
import { UpdateProductTypeDto } from './dto/update-product-type.dto';

@Injectable()
export class ProductTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateProductTypeDto, ctx: AuthContext) {
    const existing = await this.prisma.productType.findFirst({
      where: {
        companyId: ctx.companyId,
        code: dto.code,
      },
    });
    if (existing) {
      throw new AppException('DUPLICATE_CODE', 'Product type code already exists in this company', 409);
    }

    const productType = await this.prisma.productType.create({
      data: {
        companyId: ctx.companyId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        isStockable: dto.isStockable ?? true,
        isService: dto.isService ?? false,
        hasVariants: dto.hasVariants ?? false,
        hasBom: dto.hasBom ?? false,
      },
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_types',
      recordId: productType.id,
      action: 'insert',
      newData: { code: productType.code, name: productType.name },
    });

    return productType;
  }

  async list(dto: ListProductTypesDto, ctx: AuthContext) {
    const where: Prisma.ProductTypeWhereInput = {
      OR: [{ companyId: ctx.companyId }, { companyId: null }],
      ...(dto.status ? { status: dto.status } : {}),
      ...(dto.isStockable !== undefined ? { isStockable: dto.isStockable } : {}),
      ...(dto.isService !== undefined ? { isService: dto.isService } : {}),
      ...(dto.hasVariants !== undefined ? { hasVariants: dto.hasVariants } : {}),
      ...(dto.hasBom !== undefined ? { hasBom: dto.hasBom } : {}),
      ...(dto.search
        ? {
            AND: [
              {
                OR: [
                  { code: { contains: dto.search, mode: 'insensitive' } },
                  { name: { contains: dto.search, mode: 'insensitive' } },
                  { description: { contains: dto.search, mode: 'insensitive' } },
                ],
              },
            ],
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.productType.findMany({
        where,
        orderBy: buildSafeOrderBy(dto.sort, 'productType', { code: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.productType.count({ where }),
    ]);

    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string, ctx: AuthContext) {
    const productType = await this.prisma.productType.findFirst({
      where: {
        id,
        OR: [{ companyId: ctx.companyId }, { companyId: null }],
      },
    });
    if (!productType) {
      throw new AppException('NOT_FOUND', 'Product type not found', 404);
    }
    return productType;
  }

  async update(id: string, dto: UpdateProductTypeDto, ctx: AuthContext) {
    const productType = await this.findOne(id, ctx);
    if (!productType.companyId && !ctx.roles.includes('ADMIN')) {
      throw new AppException('FORBIDDEN', 'Cannot modify system-default product type', 403);
    }

    const updated = await this.prisma.productType.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        isStockable: dto.isStockable,
        isService: dto.isService,
        hasVariants: dto.hasVariants,
        hasBom: dto.hasBom,
        status: dto.status,
      },
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_types',
      recordId: id,
      action: 'update',
      oldData: { name: productType.name, status: productType.status },
      newData: { name: updated.name, status: updated.status },
    });

    return updated;
  }

  async deactivate(id: string, ctx: AuthContext) {
    const productType = await this.findOne(id, ctx);
    if (!productType.companyId && !ctx.roles.includes('ADMIN')) {
      throw new AppException('FORBIDDEN', 'Cannot deactivate system-default product type', 403);
    }

    const updated = await this.prisma.productType.update({
      where: { id },
      data: { status: 'inactive' },
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_types',
      recordId: id,
      action: 'deactivate',
      oldData: { status: productType.status },
      newData: { status: 'inactive' },
    });

    return updated;
  }
}
