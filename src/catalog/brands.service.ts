import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { ListBrandsDto } from './dto/list-brands.dto';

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
}
