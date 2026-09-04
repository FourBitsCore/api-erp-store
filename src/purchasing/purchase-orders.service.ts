import { Injectable } from '@nestjs/common';
import { Prisma, PurchaseRequest, PurchaseRequestItem } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { calculateTotals, lineNetAmount } from './utils/totals';
import { resolvePurchaseRefs } from './utils/refs';

const PURCHASE_ORDER_LIST_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  _count: { select: { goodsReceipts: true, purchaseInvoices: true } },
} as const;

const PURCHASE_ORDER_DETAIL_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  branch: { select: { id: true, code: true, name: true } },
  request: { select: { id: true, requestNumber: true, status: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
  goodsReceipts: { select: { id: true, receiptNumber: true, status: true } },
  purchaseInvoices: { select: { id: true, invoiceNumber: true, status: true } },
} as const;

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreatePurchaseOrderDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.requestId) {
        await this.requireRequest(tx, dto.requestId, companyId);
      }
      const taxMap = await resolvePurchaseRefs(tx, companyId, {
        supplierId: dto.supplierId,
        branchId: dto.branchId,
        variantIds: dto.items.map((item) => item.variantId),
        taxIds: dto.items.map((item) => item.taxId),
      });
      const totals = calculateTotals(dto.items, taxMap);
      const orderNumber = await this.docNumbers.next(tx, companyId, 'PO');
      const order = await tx.purchaseOrder.create({
        data: {
          companyId,
          branchId: dto.branchId ?? null,
          supplierId: dto.supplierId,
          requestId: dto.requestId ?? null,
          orderNumber,
          orderDate: dto.orderDate ? new Date(dto.orderDate) : undefined,
          status: 'draft',
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: totals.discountAmount,
          totalAmount: totals.totalAmount,
          createdBy: userId,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
              unitPrice: toDecimal(item.unitPrice),
              discountAmount: item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0),
              taxId: item.taxId ?? null,
              lineTotal: lineNetAmount(item),
            })),
          },
        },
        include: PURCHASE_ORDER_DETAIL_INCLUDE,
      });
      await this.audit.log({
        companyId,
        userId,
        tableName: 'purchase_orders',
        recordId: order.id,
        action: 'insert',
        newData: { orderNumber, status: 'draft', requestId: dto.requestId ?? null, totalAmount: totals.totalAmount.toString() },
      });
      return order;
    });
  }

  async createFromRequest(
    tx: Tx,
    companyId: string,
    request: PurchaseRequest & { items: PurchaseRequestItem[] },
    supplierId: string,
    userId: string,
  ) {
    const supplier = await tx.supplier.findFirst({
      where: { id: supplierId, companyId, status: 'active' },
    });
    if (!supplier) {
      throw new AppException('INVALID_REFERENCE', 'Supplier does not belong to the active company', 400);
    }

    const variantIds = [...new Set(request.items.map((item) => item.variantId))];
    const variants = await tx.productVariant.findMany({
      where: { companyId, status: 'active', id: { in: variantIds } },
    });
    if (variants.length !== variantIds.length) {
      throw new AppException('INVALID_REFERENCE', 'One or more variants do not belong to the active company', 400);
    }
    const costByVariant = new Map(variants.map((variant) => [variant.id, variant.costPrice]));

    const lines = request.items.map((item) => ({
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: costByVariant.get(item.variantId) ?? toDecimal(0),
      discountAmount: toDecimal(0),
      taxId: null,
    }));
    const totals = calculateTotals(lines, new Map());
    const orderNumber = await this.docNumbers.next(tx, companyId, 'PO');
    const order = await tx.purchaseOrder.create({
      data: {
        companyId,
        branchId: request.branchId,
        supplierId,
        requestId: request.id,
        orderNumber,
        status: 'draft',
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        totalAmount: totals.totalAmount,
        createdBy: userId,
        items: {
          create: lines.map((line) => ({
            variantId: line.variantId,
            quantity: toDecimal(line.quantity),
            unitPrice: toDecimal(line.unitPrice),
            discountAmount: toDecimal(0),
            taxId: null,
            lineTotal: lineNetAmount(line),
          })),
        },
      },
      include: PURCHASE_ORDER_DETAIL_INCLUDE,
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'purchase_orders',
      recordId: order.id,
      action: 'insert',
      newData: { orderNumber, status: 'draft', requestId: request.id, totalAmount: totals.totalAmount.toString() },
    });
    return order;
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.PurchaseOrderWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: 'insensitive' as const } },
              { supplier: { name: { contains: search, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'purchaseOrder', { orderNumber: 'desc' }),
        ...pageParams(pagination),
        include: PURCHASE_ORDER_LIST_INCLUDE,
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const order = await this.prisma.purchaseOrder.findFirst({
      where: { id, companyId },
      include: PURCHASE_ORDER_DETAIL_INCLUDE,
    });
    if (!order) {
      throw new AppException('NOT_FOUND', 'Purchase order not found', 404);
    }
    return order;
  }

  async update(id: string, companyId: string, dto: CreatePurchaseOrderDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findFirst({ where: { id, companyId } });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Purchase order not found', 404);
      }
      if (order.status !== 'draft') {
        throw new AppException('INVALID_STATE', 'Only draft purchase orders can be updated', 422);
      }
      if (dto.requestId) {
        await this.requireRequest(tx, dto.requestId, companyId);
      }
      const taxMap = await resolvePurchaseRefs(tx, companyId, {
        supplierId: dto.supplierId,
        branchId: dto.branchId,
        variantIds: dto.items.map((item) => item.variantId),
        taxIds: dto.items.map((item) => item.taxId),
      });
      const totals = calculateTotals(dto.items, taxMap);

      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      const updated = await tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId: dto.supplierId,
          branchId: dto.branchId ?? null,
          requestId: dto.requestId ?? null,
          orderDate: dto.orderDate ? new Date(dto.orderDate) : undefined,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: totals.discountAmount,
          totalAmount: totals.totalAmount,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
              unitPrice: toDecimal(item.unitPrice),
              discountAmount: item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0),
              taxId: item.taxId ?? null,
              lineTotal: lineNetAmount(item),
            })),
          },
        },
        include: PURCHASE_ORDER_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'purchase_orders',
        recordId: id,
        action: 'update',
        oldData: { totalAmount: order.totalAmount.toString(), status: order.status },
        newData: { totalAmount: updated.totalAmount.toString(), status: updated.status },
      });
      return updated;
    });
  }

  async submit(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'submitted');
  }

  async approve(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'approved');
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findFirst({ where: { id, companyId } });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Purchase order not found', 404);
      }
      assertTransition('purchase_order', order.status, target);
      const updated = await tx.purchaseOrder.update({
        where: { id },
        data: { status: target },
        include: PURCHASE_ORDER_DETAIL_INCLUDE,
      });
      return { result: updated, previousStatus: order.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'purchase_orders',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: target },
    });
    return result;
  }

  private async requireRequest(tx: Tx, requestId: string, companyId: string) {
    const request = await tx.purchaseRequest.findFirst({ where: { id: requestId, companyId } });
    if (!request) {
      throw new AppException('INVALID_REFERENCE', 'Purchase request does not belong to this company', 400);
    }
    return request;
  }
}
