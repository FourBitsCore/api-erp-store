import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBillOfMaterialDto, BomItemDto } from './dto/create-bill-of-material.dto';

const BOM_DETAIL_INCLUDE = {
  finishedVariant: {
    select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } },
  },
  items: {
    include: {
      materialVariant: {
        select: { id: true, sku: true, variantName: true, costPrice: true, product: { select: { code: true, name: true } } },
      },
    },
  },
} as const;

@Injectable()
export class BillOfMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateBillOfMaterialDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const finishedVariant = await tx.productVariant.findFirst({
        where: { id: dto.finishedVariantId, companyId, status: 'active' },
      });
      if (!finishedVariant) {
        throw new AppException('INVALID_REFERENCE', 'Finished variant does not belong to active company', 400);
      }

      const materialIds = [...new Set(dto.items.map((i) => i.materialVariantId))];
      const materials = await tx.productVariant.findMany({
        where: { companyId, status: 'active', id: { in: materialIds } },
      });
      if (materials.length !== materialIds.length) {
        throw new AppException('INVALID_REFERENCE', 'One or more material variants are invalid', 400);
      }

      if (materialIds.includes(dto.finishedVariantId)) {
        throw new AppException('INVALID_REFERENCE', 'Finished variant cannot be same as a material variant', 400);
      }

      const version = dto.version ?? '1';
      const existing = await tx.billOfMaterial.findFirst({
        where: { companyId, finishedVariantId: dto.finishedVariantId, version },
      });
      if (existing) {
        throw new AppException('DUPLICATE', 'BOM with this version already exists for this variant', 409, { bomId: existing.id });
      }

      const bom = await tx.billOfMaterial.create({
        data: {
          companyId,
          finishedVariantId: dto.finishedVariantId,
          version,
          outputQuantity: toDecimal(dto.outputQuantity),
          items: {
            create: dto.items.map((item) => ({
              materialVariantId: item.materialVariantId,
              quantity: toDecimal(item.quantity),
              scrapPercent: item.scrapPercent ? toDecimal(item.scrapPercent) : toDecimal(0),
            })),
          },
        },
        include: BOM_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'bill_of_materials',
        recordId: bom.id,
        action: 'insert',
        newData: { finishedVariantId: dto.finishedVariantId, version },
      });

      return bom;
    });
  }

  async list(companyId: string, pagination: PaginationDto, search?: string, activeOnly?: boolean) {
    const where: Prisma.BillOfMaterialWhereInput = {
      companyId,
      ...(activeOnly ? { isActive: true } : {}),
      ...(search
        ? {
            finishedVariant: {
              OR: [
                { sku: { contains: search, mode: 'insensitive' as const } },
                { variantName: { contains: search, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.billOfMaterial.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'billOfMaterial', { version: 'asc' }),
        ...pageParams(pagination),
        include: {
          finishedVariant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.billOfMaterial.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const bom = await this.prisma.billOfMaterial.findFirst({ where: { id, companyId }, include: BOM_DETAIL_INCLUDE });
    if (!bom) {
      throw new AppException('NOT_FOUND', 'Bill of material not found', 404);
    }
    return bom;
  }

  async deactivate(id: string, companyId: string, userId: string) {
    const bom = await this.findOne(id, companyId);
    if (!bom.isActive) {
      throw new AppException('INVALID_STATE', 'BOM is already inactive', 422);
    }
    const updated = await this.prisma.billOfMaterial.update({ where: { id }, data: { isActive: false }, include: BOM_DETAIL_INCLUDE });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'bill_of_materials',
      recordId: id,
      action: 'update',
      oldData: { isActive: true },
      newData: { isActive: false },
    });
    return updated;
  }

  async reactivate(id: string, companyId: string, userId: string) {
    const bom = await this.findOne(id, companyId);
    if (bom.isActive) {
      throw new AppException('INVALID_STATE', 'BOM is already active', 422);
    }
    const updated = await this.prisma.billOfMaterial.update({ where: { id }, data: { isActive: true }, include: BOM_DETAIL_INCLUDE });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'bill_of_materials',
      recordId: id,
      action: 'update',
      oldData: { isActive: false },
      newData: { isActive: true },
    });
    return updated;
  }
}