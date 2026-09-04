import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { toDecimal } from '../common/validators/money';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsDto } from './dto/list-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const PRODUCT_INCLUDE = {
  variants: {
    include: {
      unit: true,
      product: { select: { id: true, code: true, name: true } },
    },
  },
  category: true,
  brand: true,
  baseUnit: true,
  type: true,
} satisfies Prisma.ProductInclude;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateProductDto, ctx: AuthContext) {
    if (dto.trackBatch && dto.trackSerial) {
      throw new AppException(
        'INVALID_STATE',
        'Product cannot track both batch and serial numbers',
        422,
      );
    }
    await this.validateReferences(dto, ctx.companyId);

    let productTypeId = dto.productTypeId;
    let productType = dto.productType ?? 'simple';

    if (productTypeId) {
      const type = await this.prisma.productType.findFirst({
        where: { id: productTypeId, OR: [{ companyId: ctx.companyId }, { companyId: null }] },
      });
      if (!type) {
        throw new AppException('INVALID_REFERENCE', 'Product type not found', 400, {
          productTypeId,
        });
      }
      productType = type.code;
    } else if (productType) {
      const type = await this.prisma.productType.findFirst({
        where: { code: productType, OR: [{ companyId: ctx.companyId }, { companyId: null }] },
      });
      if (type) {
        productTypeId = type.id;
      }
    }

    const product = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          companyId: ctx.companyId,
          code: dto.code,
          name: dto.name,
          description: dto.description,
          productType,
          productTypeId,
          categoryId: dto.categoryId,
          brandId: dto.brandId,
          baseUnitId: dto.baseUnitId,
          trackBatch: dto.trackBatch ?? false,
          trackSerial: dto.trackSerial ?? false,
        },
      });
      if (dto.variants?.length) {
        await tx.productVariant.createMany({
          data: dto.variants.map((variant) => ({
            productId: created.id,
            companyId: ctx.companyId,
            unitId: variant.unitId ?? dto.baseUnitId,
            sku: variant.sku,
            barcode: variant.barcode,
            variantName: variant.variantName,
            costPrice: variant.costPrice !== undefined ? toDecimal(variant.costPrice) : undefined,
            sellingPrice:
              variant.sellingPrice !== undefined ? toDecimal(variant.sellingPrice) : undefined,
            weightGram:
              variant.weightGram !== undefined ? toDecimal(variant.weightGram) : undefined,
          })),
        });
      }
      return tx.product.findUniqueOrThrow({ where: { id: created.id }, include: PRODUCT_INCLUDE });
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'products',
      recordId: product.id,
      action: 'insert',
      newData: { code: product.code, name: product.name, productType: product.productType },
    });
    return product;
  }

  async list(dto: ListProductsDto, ctx: AuthContext) {
    const where: Prisma.ProductWhereInput = {
      companyId: ctx.companyId,
      ...(dto.search
        ? {
            OR: [
              { code: { contains: dto.search, mode: 'insensitive' as const } },
              { name: { contains: dto.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(dto.productType ? { productType: dto.productType } : {}),
      ...(dto.status ? { status: dto.status } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: PRODUCT_INCLUDE,
        orderBy: buildSafeOrderBy(dto.sort, 'product', { code: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.product.count({ where }),
    ]);
    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string, ctx: AuthContext) {
    const product = await this.prisma.product.findFirst({
      where: { id, companyId: ctx.companyId },
      include: PRODUCT_INCLUDE,
    });
    if (!product) {
      throw new AppException('NOT_FOUND', 'Product not found', 404);
    }
    return product;
  }

  async update(id: string, dto: UpdateProductDto, ctx: AuthContext) {
    const product = await this.findOne(id, ctx);
    if (product.status !== 'active') {
      throw new AppException('INVALID_STATE', 'Cannot update an inactive product', 422, {
        productId: id,
        status: product.status,
      });
    }
    if (dto.categoryId) {
      await this.assertCategoryBelongsToCompany(dto.categoryId, ctx.companyId);
    }
    if (dto.brandId) {
      await this.assertBrandBelongsToCompany(dto.brandId, ctx.companyId);
    }
    const trackBatch = dto.trackBatch ?? product.trackBatch;
    const trackSerial = dto.trackSerial ?? product.trackSerial;
    if (trackBatch && trackSerial) {
      throw new AppException(
        'INVALID_STATE',
        'Product cannot track both batch and serial numbers',
        422,
      );
    }
    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        categoryId: dto.categoryId,
        brandId: dto.brandId,
        trackBatch: dto.trackBatch,
        trackSerial: dto.trackSerial,
        status: dto.status,
      },
      include: PRODUCT_INCLUDE,
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'products',
      recordId: id,
      action: 'update',
      oldData: { name: product.name, status: product.status },
      newData: { name: updated.name, status: updated.status },
    });
    return updated;
  }

  async deactivate(id: string, ctx: AuthContext) {
    const product = await this.findOne(id, ctx);
    const updated = await this.prisma.product.update({
      where: { id },
      data: { status: 'inactive' },
      include: PRODUCT_INCLUDE,
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'products',
      recordId: id,
      action: 'update',
      oldData: { status: product.status },
      newData: { status: updated.status },
    });
    return updated;
  }

  private async validateReferences(dto: CreateProductDto, companyId: string) {
    if (dto.categoryId) {
      await this.assertCategoryBelongsToCompany(dto.categoryId, companyId);
    }
    if (dto.brandId) {
      await this.assertBrandBelongsToCompany(dto.brandId, companyId);
    }
    await this.assertUnitExists(dto.baseUnitId);
    const variantUnitIds = [...new Set((dto.variants ?? []).map((v) => v.unitId).filter(Boolean))];
    for (const unitId of variantUnitIds) {
      await this.assertUnitExists(unitId as string);
    }
  }

  private async assertCategoryBelongsToCompany(categoryId: string, companyId: string) {
    const category = await this.prisma.productCategory.findFirst({
      where: { id: categoryId, companyId },
    });
    if (!category) {
      throw new AppException('INVALID_REFERENCE', 'Category not found for this company', 400, {
        categoryId,
      });
    }
  }

  private async assertBrandBelongsToCompany(brandId: string, companyId: string) {
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, companyId } });
    if (!brand) {
      throw new AppException('INVALID_REFERENCE', 'Brand not found for this company', 400, {
        brandId,
      });
    }
  }

  private async assertUnitExists(unitId: string) {
    const unit = await this.prisma.unit.findUnique({ where: { id: unitId } });
    if (!unit) {
      throw new AppException('INVALID_REFERENCE', 'Unit not found', 400, { unitId });
    }
  }
}
