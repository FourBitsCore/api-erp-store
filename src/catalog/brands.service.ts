import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBrandDto } from './dto/create-brand.dto';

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

  async list(ctx: AuthContext) {
    return this.prisma.brand.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { name: 'asc' },
    });
  }
}
