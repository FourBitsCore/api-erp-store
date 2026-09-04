import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto';

@Injectable()
export class ProductCategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateProductCategoryDto, ctx: AuthContext) {
    if (dto.parentId) {
      await this.assertParentBelongsToCompany(dto.parentId, ctx.companyId);
    }
    const category = await this.prisma.productCategory.create({
      data: {
        companyId: ctx.companyId,
        code: dto.code,
        name: dto.name,
        parentId: dto.parentId,
      },
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_categories',
      recordId: category.id,
      action: 'insert',
      newData: { code: category.code, name: category.name },
    });
    return category;
  }

  async list(ctx: AuthContext) {
    return this.prisma.productCategory.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { code: 'asc' },
    });
  }

  async findOne(id: string, ctx: AuthContext) {
    const category = await this.prisma.productCategory.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!category) {
      throw new AppException('NOT_FOUND', 'Product category not found', 404);
    }
    return category;
  }

  async update(id: string, dto: UpdateProductCategoryDto, ctx: AuthContext) {
    const category = await this.findOne(id, ctx);
    if (dto.parentId) {
      if (dto.parentId === id) {
        throw new AppException('INVALID_REFERENCE', 'Category cannot be its own parent', 400, {
          categoryId: id,
        });
      }
      await this.assertParentBelongsToCompany(dto.parentId, ctx.companyId);
    }
    const updated = await this.prisma.productCategory.update({
      where: { id },
      data: {
        name: dto.name,
        parentId: dto.parentId,
        status: dto.status,
      },
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_categories',
      recordId: id,
      action: 'update',
      oldData: { name: category.name, status: category.status },
      newData: { name: updated.name, status: updated.status },
    });
    return updated;
  }

  private async assertParentBelongsToCompany(parentId: string, companyId: string) {
    const parent = await this.prisma.productCategory.findFirst({
      where: { id: parentId, companyId },
    });
    if (!parent) {
      throw new AppException(
        'INVALID_REFERENCE',
        'Parent category not found for this company',
        400,
        { parentId },
      );
    }
  }
}
