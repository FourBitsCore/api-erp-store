import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from './stock.service';
import { CreateStockOpnameDto } from './dto/create-stock-opname.dto';
import { SubmitOpnameCountsDto } from './dto/submit-opname-counts.dto';

const OPNAME_INCLUDE = {
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

@Injectable()
export class StockOpnamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateStockOpnameDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findFirst({
        where: { id: dto.warehouseId, companyId, status: 'active' },
      });
      if (!warehouse) {
        throw new AppException('INVALID_REFERENCE', 'Warehouse does not belong to the active company', 400);
      }
      const variants = await tx.productVariant.findMany({
        where: { companyId, status: 'active', id: { in: dto.items.map((item) => item.variantId) } },
      });
      if (variants.length !== new Set(dto.items.map((item) => item.variantId)).size) {
        throw new AppException('INVALID_REFERENCE', 'One or more variants do not belong to the active company', 400);
      }

      const balances = await tx.stockBalance.groupBy({
        by: ['variantId'],
        where: { warehouseId: warehouse.id, variantId: { in: dto.items.map((item) => item.variantId) } },
        _sum: { quantity: true },
      });
      const systemQuantities = new Map(
        balances.map((balance) => [balance.variantId, balance._sum.quantity ?? new Prisma.Decimal(0)]),
      );

      const opnameNumber = await this.docNumbers.next(tx, companyId, 'OP');
      const opname = await tx.stockOpname.create({
        data: {
          companyId,
          warehouseId: warehouse.id,
          opnameNumber,
          opnameDate: dto.opnameDate ? new Date(dto.opnameDate) : undefined,
          status: 'draft',
          createdBy: userId,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              systemQuantity: systemQuantities.get(item.variantId) ?? toDecimal(0),
              countedQuantity: toDecimal(0),
            })),
          },
        },
        include: OPNAME_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'stock_opnames',
        recordId: opname.id,
        action: 'insert',
        newData: { opnameNumber, status: 'draft' },
      });
      return opname;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string) {
    const where = { companyId, ...(status ? { status } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockOpname.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'stockOpname', { opnameNumber: 'desc' }),
        ...pageParams(pagination),
        include: OPNAME_INCLUDE,
      }),
      this.prisma.stockOpname.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const opname = await this.prisma.stockOpname.findFirst({
      where: { id, companyId },
      include: OPNAME_INCLUDE,
    });
    if (!opname) {
      throw new AppException('NOT_FOUND', 'Stock opname not found', 404);
    }
    return opname;
  }

  async submitCounts(id: string, companyId: string, dto: SubmitOpnameCountsDto, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const opname = await tx.stockOpname.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!opname) {
        throw new AppException('NOT_FOUND', 'Stock opname not found', 404);
      }
      assertTransition('stock_opname', opname.status, 'counted');

      const countedVariants = new Set(dto.items.map((item) => item.variantId));
      if (countedVariants.size !== dto.items.length) {
        throw new AppException('INVALID_INPUT', 'Duplicate variants in count submission', 400);
      }
      const opnameVariants = new Set(opname.items.map((item) => item.variantId));
      for (const variantId of countedVariants) {
        if (!opnameVariants.has(variantId)) {
          throw new AppException('INVALID_REFERENCE', `Variant ${variantId} is not part of this opname`, 400);
        }
      }

      for (const item of dto.items) {
        await tx.stockOpnameItem.updateMany({
          where: { opnameId: id, variantId: item.variantId },
          data: { countedQuantity: toDecimal(item.countedQuantity) },
        });
      }

      return tx.stockOpname.update({
        where: { id },
        data: { status: 'counted' },
        include: OPNAME_INCLUDE,
      });
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'stock_opnames',
      recordId: id,
      action: 'update',
      newData: { status: 'counted' },
    });
    return result;
  }

  async approve(id: string, companyId: string, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const opname = await tx.stockOpname.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!opname) {
        throw new AppException('NOT_FOUND', 'Stock opname not found', 404);
      }
      assertTransition('stock_opname', opname.status, 'approved');

      await this.stockService.applyMovements(
        tx,
        opname.items
          .map((item) => ({
            companyId,
            warehouseId: opname.warehouseId,
            variantId: item.variantId,
            transactionType: 'adjustment' as const,
            quantity: item.countedQuantity.toString(),
            signedQuantity: item.countedQuantity.minus(item.systemQuantity).toString(),
            referenceType: 'stock_opname',
            referenceId: opname.id,
            createdBy: userId,
          }))
          .filter((item) => !toDecimal(item.signedQuantity).isZero()),
      );

      return tx.stockOpname.update({
        where: { id },
        data: { status: 'approved' },
        include: OPNAME_INCLUDE,
      });
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'stock_opnames',
      recordId: id,
      action: 'update',
      newData: { status: 'approved' },
    });
    return result;
  }

  async cancel(id: string, companyId: string, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const opname = await tx.stockOpname.findFirst({ where: { id, companyId } });
      if (!opname) {
        throw new AppException('NOT_FOUND', 'Stock opname not found', 404);
      }
      assertTransition('stock_opname', opname.status, 'cancelled');
      return tx.stockOpname.update({
        where: { id },
        data: { status: 'cancelled' },
        include: OPNAME_INCLUDE,
      });
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'stock_opnames',
      recordId: id,
      action: 'update',
      newData: { status: 'cancelled' },
    });
    return result;
  }
}
