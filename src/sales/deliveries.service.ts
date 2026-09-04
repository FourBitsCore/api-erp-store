import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { Decimal, toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';
import { StockService } from '../inventory/stock.service';
import { CreateDeliveryDto } from './dto/create-delivery.dto';

const DELIVERY_LIST_INCLUDE = {
  salesOrder: { select: { id: true, orderNumber: true, status: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  _count: { select: { items: true } },
} as const;

const DELIVERY_DETAIL_INCLUDE = {
  salesOrder: { select: { id: true, orderNumber: true, status: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

const COUNTED_DELIVERY_STATUSES = ['packed', 'shipped', 'completed'];
const SHIPPED_DELIVERY_STATUSES = ['shipped', 'completed'];

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateDeliveryDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findFirst({
        where: { id: dto.salesOrderId, companyId },
        include: { items: true },
      });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Sales order not found', 404);
      }
      if (order.status !== 'confirmed' && order.status !== 'processing') {
        throw new AppException('INVALID_STATE', 'Deliveries can only be created for confirmed or processing sales orders', 422, {
          salesOrderStatus: order.status,
        });
      }
      const warehouse = await tx.warehouse.findFirst({
        where: { id: dto.warehouseId, companyId, status: 'active' },
      });
      if (!warehouse) {
        throw new AppException('INVALID_REFERENCE', 'Warehouse does not belong to the active company', 400);
      }

      const ordered = new Map<string, Decimal>(order.items.map((item) => [item.variantId, item.quantity]));
      const requested = new Map<string, Decimal>();
      for (const item of dto.items) {
        if (!ordered.has(item.variantId)) {
          throw new AppException('INVALID_REFERENCE', 'Variant is not present on the sales order', 400, {
            variantId: item.variantId,
          });
        }
        requested.set(
          item.variantId,
          (requested.get(item.variantId) ?? toDecimal(0)).plus(toDecimal(item.quantity)),
        );
      }

      const deliveredItems = await tx.deliveryItem.findMany({
        where: {
          variantId: { in: [...requested.keys()] },
          delivery: { salesOrderId: order.id, companyId, status: { in: COUNTED_DELIVERY_STATUSES } },
        },
        select: { variantId: true, quantity: true },
      });
      const delivered = new Map<string, Decimal>();
      for (const item of deliveredItems) {
        delivered.set(item.variantId, (delivered.get(item.variantId) ?? toDecimal(0)).plus(item.quantity));
      }

      for (const [variantId, requestedQuantity] of requested) {
        const orderedQuantity = ordered.get(variantId) ?? toDecimal(0);
        const alreadyDelivered = delivered.get(variantId) ?? toDecimal(0);
        const remaining = orderedQuantity.minus(alreadyDelivered);
        if (requestedQuantity.gt(remaining)) {
          throw new AppException('OVER_DELIVERY', 'Delivery quantity exceeds the remaining undelivered quantity', 422, {
            variantId,
            ordered: orderedQuantity.toString(),
            alreadyDelivered: alreadyDelivered.toString(),
            requested: requestedQuantity.toString(),
            remaining: remaining.toString(),
          });
        }
      }

      const deliveryNumber = await this.docNumbers.next(tx, companyId, 'DL');
      const delivery = await tx.delivery.create({
        data: {
          companyId,
          salesOrderId: dto.salesOrderId,
          warehouseId: dto.warehouseId,
          deliveryNumber,
          deliveryDate: dto.deliveryDate ? new Date(dto.deliveryDate) : undefined,
          status: 'draft',
          createdBy: userId,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
              batchId: item.batchId ?? null,
              serialId: item.serialId ?? null,
            })),
          },
        },
        include: DELIVERY_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'deliveries',
        recordId: delivery.id,
        action: 'insert',
        newData: {
          deliveryNumber,
          status: 'draft',
          salesOrderId: order.id,
          orderNumber: order.orderNumber,
        },
      });
      return delivery;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.DeliveryWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search ? { deliveryNumber: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.delivery.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'delivery', { deliveryNumber: 'desc' }),
        ...pageParams(pagination),
        include: DELIVERY_LIST_INCLUDE,
      }),
      this.prisma.delivery.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const delivery = await this.prisma.delivery.findFirst({
      where: { id, companyId },
      include: DELIVERY_DETAIL_INCLUDE,
    });
    if (!delivery) {
      throw new AppException('NOT_FOUND', 'Delivery not found', 404);
    }
    return delivery;
  }

  async pack(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'packed');
  }

  async ship(id: string, companyId: string, userId: string) {
    const { result, previousStatus, salesOrderStatus } = await this.prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findFirst({
        where: { id, companyId },
        include: { items: { include: { variant: true } } },
      });
      if (!delivery) {
        throw new AppException('NOT_FOUND', 'Delivery not found', 404);
      }
      assertTransition('delivery', delivery.status, 'shipped');

      await this.stockService.applyMovements(
        tx,
        delivery.items.map((item) => ({
          companyId,
          warehouseId: delivery.warehouseId,
          variantId: item.variantId,
          batchId: item.batchId,
          serialId: item.serialId,
          transactionType: 'sale' as const,
          quantity: item.quantity.toString(),
          unitCost: item.variant.costPrice.toString(),
          referenceType: 'delivery',
          referenceId: delivery.id,
          createdBy: userId,
        })),
      );

      const updated = await tx.delivery.update({
        where: { id },
        data: { status: 'shipped' },
        include: DELIVERY_DETAIL_INCLUDE,
      });

      const salesOrderStatus = delivery.salesOrderId
        ? await this.recomputeOrderProgress(tx, companyId, delivery.salesOrderId)
        : null;
      return { result: updated, previousStatus: delivery.status, salesOrderStatus };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'deliveries',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: 'shipped', salesOrderStatus: salesOrderStatus ?? undefined },
    });
    return result;
  }

  async complete(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'completed');
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findFirst({ where: { id, companyId } });
      if (!delivery) {
        throw new AppException('NOT_FOUND', 'Delivery not found', 404);
      }
      assertTransition('delivery', delivery.status, target);
      const updated = await tx.delivery.update({
        where: { id },
        data: { status: target },
        include: DELIVERY_DETAIL_INCLUDE,
      });
      return { result: updated, previousStatus: delivery.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'deliveries',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: target },
    });
    return result;
  }

  private async recomputeOrderProgress(tx: Tx, companyId: string, salesOrderId: string): Promise<string | null> {
    const order = await tx.salesOrder.findFirst({
      where: { id: salesOrderId, companyId },
      include: { items: true },
    });
    if (!order) {
      return null;
    }

    const deliveredItems = await tx.deliveryItem.findMany({
      where: {
        delivery: { salesOrderId, status: { in: SHIPPED_DELIVERY_STATUSES } },
      },
      select: { variantId: true, quantity: true },
    });
    const delivered = new Map<string, Decimal>();
    for (const item of deliveredItems) {
      delivered.set(item.variantId, (delivered.get(item.variantId) ?? toDecimal(0)).plus(item.quantity));
    }

    const fullyDelivered = order.items.every((item) =>
      (delivered.get(item.variantId) ?? toDecimal(0)).gte(item.quantity),
    );
    const target = fullyDelivered ? 'completed' : 'processing';

    let status = order.status;
    if (target === 'completed') {
      if (status === 'confirmed') {
        assertTransition('sales_order', 'confirmed', 'processing');
        status = 'processing';
      }
      if (status === 'processing') {
        assertTransition('sales_order', status, 'completed');
        status = 'completed';
      }
    } else if (target === 'processing' && status === 'confirmed') {
      assertTransition('sales_order', 'confirmed', 'processing');
      status = 'processing';
    }
    if (status === order.status) {
      return order.status;
    }

    await tx.salesOrder.update({ where: { id: salesOrderId }, data: { status } });
    return status;
  }
}
