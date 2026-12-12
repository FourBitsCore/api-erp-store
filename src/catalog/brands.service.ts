import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { ListBrandsDto } from './dto/list-brands.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateBrandDto, ctx: AuthContext) {
    const brand = await this.prisma.brand.create({
      data: { companyId: ctx.companyId, name: dto.name },
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'brands',
      recordId: brand.id,
      action: 'insert',
      newData: { name: brand.name },
    });
    return brand;
  }

  async list(dto: ListBrandsDto, ctx: AuthContext) {
    const where: Prisma.BrandWhereInput = {
      companyId: ctx.companyId,
      ...(dto.search
        ? {
            name: { contains: dto.search, mode: 'insensitive' },
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.brand.findMany({
        where,
        orderBy: buildSafeOrderBy(dto.sort, 'brand', { name: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.brand.count({ where }),
    ]);

    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string, ctx: AuthContext) {
    const brand = await this.prisma.brand.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!brand) {
      throw new AppException('NOT_FOUND', 'Brand not found', 404);
    }
    return brand;
  }

  async update(id: string, dto: UpdateBrandDto, ctx: AuthContext) {
    const brand = await this.findOne(id, ctx);
    const updated = await this.prisma.brand.update({
      where: { id },
      data: { name: dto.name },
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'brands',
      recordId: id,
      action: 'update',
      oldData: { name: brand.name },
      newData: { name: updated.name },
    });
    return updated;
  }

  async delete(id: string, ctx: AuthContext) {
    const brand = await this.findOne(id, ctx);
    const productCount = await this.prisma.product.count({
      where: { brandId: id },
    });
    if (productCount > 0) {
      throw new AppException(
        'BRAND_IN_USE',
        'Cannot delete brand because it is used by products',
        400,
        { productCount },
      );
    }

    await this.prisma.brand.delete({
      where: { id },
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'brands',
      recordId: id,
      action: 'delete',
      oldData: { name: brand.name },
    });

    return { id, deleted: true };
  }
}
