import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { toDecimal } from '../common/validators/money';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { ListProductVariantsDto } from './dto/list-product-variants.dto';
import { UpdateProductVariantDto } from './dto/update-product-variant.dto';

const VARIANT_LIST_INCLUDE = {
  product: { select: { id: true, code: true, name: true } },
  unit: true,
} satisfies Prisma.ProductVariantInclude;

@Injectable()
export class ProductVariantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(productId: string, dto: CreateProductVariantDto, ctx: AuthContext) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, companyId: ctx.companyId },
    });
    if (!product) {
      throw new AppException('NOT_FOUND', 'Product not found', 404);
    }
    if (product.status !== 'active') {
      throw new AppException('INVALID_STATE', 'Product is not active', 422, {
        productId,
        status: product.status,
      });
    }
    const unitId = dto.unitId ?? product.baseUnitId;
    const unit = await this.prisma.unit.findUnique({ where: { id: unitId } });
    if (!unit) {
      throw new AppException('INVALID_REFERENCE', 'Unit not found', 400, { unitId });
    }
    const variant = await this.prisma.productVariant.create({
      data: {
        productId,
        companyId: ctx.companyId,
        unitId,
        sku: dto.sku,
        barcode: dto.barcode,
        variantName: dto.variantName,
        costPrice: dto.costPrice !== undefined ? toDecimal(dto.costPrice) : undefined,
        sellingPrice: dto.sellingPrice !== undefined ? toDecimal(dto.sellingPrice) : undefined,
        weightGram: dto.weightGram !== undefined ? toDecimal(dto.weightGram) : undefined,
      },
      include: VARIANT_LIST_INCLUDE,
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_variants',
      recordId: variant.id,
      action: 'insert',
      newData: { sku: variant.sku, productId },
    });
    return variant;
  }

  async list(dto: ListProductVariantsDto, ctx: AuthContext) {
    const where: Prisma.ProductVariantWhereInput = {
      companyId: ctx.companyId,
      ...(dto.search
        ? {
            OR: [
              { sku: { contains: dto.search, mode: 'insensitive' as const } },
              {
                product: { name: { contains: dto.search, mode: 'insensitive' as const } },
              },
            ],
          }
        : {}),
      ...(dto.status ? { status: dto.status } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.productVariant.findMany({
        where,
        include: VARIANT_LIST_INCLUDE,
        orderBy: buildSafeOrderBy(dto.sort, 'productVariant', { sku: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.productVariant.count({ where }),
    ]);
    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string, ctx: AuthContext) {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id, companyId: ctx.companyId },
      include: VARIANT_LIST_INCLUDE,
    });
    if (!variant) {
      throw new AppException('NOT_FOUND', 'Product variant not found', 404);
    }
    return variant;
  }

  async update(id: string, dto: UpdateProductVariantDto, ctx: AuthContext) {
    const variant = await this.findOne(id, ctx);
    const updated = await this.prisma.productVariant.update({
      where: { id },
      data: {
        variantName: dto.variantName,
        barcode: dto.barcode,
        costPrice: dto.costPrice !== undefined ? toDecimal(dto.costPrice) : undefined,
        sellingPrice: dto.sellingPrice !== undefined ? toDecimal(dto.sellingPrice) : undefined,
        weightGram: dto.weightGram !== undefined ? toDecimal(dto.weightGram) : undefined,
        status: dto.status,
      },
      include: VARIANT_LIST_INCLUDE,
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_variants',
      recordId: id,
      action: 'update',
      oldData: { sku: variant.sku, status: variant.status },
      newData: { sku: updated.sku, status: updated.status },
    });
    return updated;
  }

  async deactivate(id: string, ctx: AuthContext) {
    const variant = await this.findOne(id, ctx);
    const updated = await this.prisma.productVariant.update({
      where: { id },
      data: { status: 'inactive' },
      include: VARIANT_LIST_INCLUDE,
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'product_variants',
      recordId: id,
      action: 'update',
      oldData: { status: variant.status },
      newData: { status: updated.status },
    });
    return updated;
  }
}
