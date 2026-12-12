import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { StockService } from '../inventory/stock.service';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';
import { ConsumeMaterialsDto } from './dto/manage-production-order.dto';
import { ProductionOrderRequestDto } from './dto/manage-production-order.dto';

const ORDER_DETAIL_INCLUDE = {
  bom: {
    select: { id: true, version: true, outputQuantity: true, finishedVariantId: true },
  },
  warehouse: { select: { id: true, code: true, name: true } },
  materials: {
    include: {
      materialVariant: {
        select: { id: true, sku: true, variantName: true, costPrice: true, product: { select: { code: true, name: true } } },
      },
    },
  },
  outputs: {
    include: {
      outputVariant: {
        select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } },
      },
    },
  },
} as const;

const ORDER_LIST_INCLUDE = {
  bom: {
    select: {
      id: true,
      version: true,
      finishedVariant: { select: { id: true, sku: true, variantName: true } },
    },
  },
  warehouse: { select: { id: true, code: true, name: true } },
  _count: { select: { materials: true, outputs: true } },
} as const;

@Injectable()
export class ProductionOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: ProductionOrderRequestDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const bom = await tx.billOfMaterial.findFirst({
        where: { id: dto.bomId, companyId, isActive: true },
        include: { items: true },
      });
      if (!bom) {
        throw new AppException('INVALID_REFERENCE', 'Active bill of material not found for this company', 400);
      }

      const warehouse = await tx.warehouse.findFirst({
        where: { id: dto.warehouseId, companyId, status: 'active' },
      });
      if (!warehouse) {
        throw new AppException('INVALID_REFERENCE', 'Warehouse does not belong to active company', 400);
      }

      const orderQuantity = toDecimal(dto.quantity);
      const scale = orderQuantity.div(bom.outputQuantity);

      const orderNumber = await this.docNumbers.next(tx, companyId, 'MO');
      const order = await tx.productionOrder.create({
        data: {
          companyId,
          bomId: bom.id,
          warehouseId: warehouse.id,
          orderNumber,
          plannedDate: dto.plannedDate ? new Date(dto.plannedDate) : undefined,
          quantity: orderQuantity,
          status: 'draft',
          createdBy: userId,
          materials: {
            create: bom.items.map((item) => ({
              materialVariantId: item.materialVariantId,
              plannedQuantity: toDecimal(item.quantity).mul(scale),
            })),
          },
        },
        include: ORDER_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'production_orders',
        recordId: order.id,
        action: 'insert',
        newData: { orderNumber, status: 'draft', bomId: bom.id },
      });

      return order;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.ProductionOrderWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search ? { orderNumber: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.productionOrder.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'productionOrder', { plannedDate: 'desc' }),
        ...pageParams(pagination),
        include: ORDER_LIST_INCLUDE,
      }),
      this.prisma.productionOrder.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const order = await this.prisma.productionOrder.findFirst({
      where: { id, companyId },
      include: ORDER_DETAIL_INCLUDE,
    });
    if (!order) {
      throw new AppException('NOT_FOUND', 'Production order not found', 404);
    }
    return order;
  }

  async plan(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'planned');
  }

  async start(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'in_progress');
  }

  async consumeMaterials(id: string, companyId: string, userId: string, dto: ConsumeMaterialsDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findFirst({
        where: { id, companyId },
        include: { materials: true },
      });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Production order not found', 404);
      }
      assertTransition('production_order', order.status, 'in_progress');

      const plannedByVariant = new Map<string, ReturnType<typeof toDecimal>>();
      for (const m of order.materials) {
        plannedByVariant.set(m.materialVariantId, toDecimal(m.plannedQuantity));
      }

      const materialRows = await tx.productionMaterial.findMany({
        where: { productionOrderId: order.id },
      });
      let anyUpdate = false;
      const movements: Record<string, ReturnType<typeof toDecimal>> = {};

      for (const item of dto.items) {
        const planned = plannedByVariant.get(item.materialVariantId);
        if (planned === undefined) {
          throw new AppException('INVALID_REFERENCE', `Material ${item.materialVariantId} is not on this production order`, 400);
        }
        const row = materialRows.find((r) => r.materialVariantId === item.materialVariantId);
        const alreadyUsed = row ? toDecimal(row.usedQuantity) : toDecimal(0);
        const usedDelta = toDecimal(item.usedQuantity);
        if (usedDelta.lte(0)) {
          throw new AppException('INVALID_QUANTITY', 'Used quantity must be greater than zero', 422);
        }
        if (alreadyUsed.plus(usedDelta).gt(planned)) {
          throw new AppException(
            'MATERIAL_OVER_USE',
            'Material usage exceeds planned quantity',
            422,
            { materialVariantId: item.materialVariantId, planned: planned.toString(), alreadyUsed: alreadyUsed.toString(), requested: usedDelta.toString() },
          );
        }
        movements[item.materialVariantId] = usedDelta;
        anyUpdate = true;
      }

      if (!anyUpdate) {
        throw new AppException('EMPTY_REQUEST', 'No material usage provided', 422);
      }

      await this.stock.applyMovements(
        tx,
        Object.entries(movements).map(([materialVariantId, quantity]) => ({
          companyId,
          warehouseId: order.warehouseId,
          variantId: materialVariantId,
          transactionType: 'production_out' as const,
          quantity: quantity.toString(),
          unitCost: '0',
          referenceType: 'production_order',
          referenceId: order.id,
          createdBy: userId,
        })),
      );

      for (const [materialVariantId, quantity] of Object.entries(movements)) {
        await tx.productionMaterial.updateMany({
          where: { productionOrderId: order.id, materialVariantId },
          data: { usedQuantity: { increment: quantity } },
        });
      }

      const updated = await tx.productionOrder.update({
        where: { id },
        data: { status: 'in_progress' },
        include: ORDER_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'production_orders',
        recordId: id,
        action: 'update',
        newData: { status: 'in_progress', materialConsumed: true },
      });

      return updated;
    });

    return result;
  }

  async complete(id: string, companyId: string, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findFirst({
        where: { id, companyId },
        include: {
          materials: { include: { materialVariant: true } },
          bom: { include: { finishedVariant: true } },
        },
      });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Production order not found', 404);
      }
      assertTransition('production_order', order.status, 'completed');

      if (!order.bom) {
        throw new AppException('INVALID_STATE', 'Production order has no bill of material', 422);
      }

      const finishedVariant = order.bom.finishedVariant;
      const outputQuantity = order.quantity;

      const totalCost = order.materials.reduce((acc, m) => {
        const unitCost = toDecimal(m.materialVariant?.costPrice ?? 0);
        return acc.plus(toDecimal(m.usedQuantity).mul(unitCost));
      }, toDecimal(0));

      const unitCost = totalCost.div(outputQuantity);

      await this.stock.applyMovements(
        tx,
        [{
          companyId,
          warehouseId: order.warehouseId,
          variantId: finishedVariant.id,
          transactionType: 'production_in' as const,
          quantity: outputQuantity.toString(),
          unitCost: unitCost.toString(),
          referenceType: 'production_order',
          referenceId: order.id,
          createdBy: userId,
        }],
      );

      await tx.productionOutput.create({
        data: {
          productionOrderId: order.id,
          outputVariantId: finishedVariant.id,
          quantity: outputQuantity,
          unitCost,
        },
      });

      const updated = await tx.productionOrder.update({
        where: { id },
        data: { status: 'completed' },
        include: { bom: { select: { id: true, version: true } }, warehouse: { select: { id: true, code: true, name: true } } },
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'production_orders',
        recordId: id,
        action: 'update',
        newData: { status: 'completed', outputVariantId: finishedVariant.id, totalCost: totalCost.toString() },
      });

      return { order: updated, output: { variantId: finishedVariant.id, sku: finishedVariant.sku, quantity: outputQuantity.toString(), unitCost: unitCost.toString() } };
    });

    return result;
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findFirst({ where: { id, companyId } });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Production order not found', 404);
      }
      assertTransition('production_order', order.status, target);
      const updated = await tx.productionOrder.update({
        where: { id },
        data: { status: target },
        include: ORDER_DETAIL_INCLUDE,
      });
      return { updated, previousStatus: order.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'production_orders',
      recordId: id,
      action: 'update',
      oldData: { status: result.previousStatus },
      newData: { status: target },
    });
    return result.updated;
  }
}