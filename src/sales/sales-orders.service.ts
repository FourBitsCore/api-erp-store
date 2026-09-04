import { Injectable } from '@nestjs/common';
import { Prisma, Quotation, QuotationItem } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';
import { CreateSalesOrderDto } from './dto/create-sales-order.dto';
import { calculateTotals, lineNetAmount } from './utils/totals';
import { resolveSalesRefs } from './utils/refs';

const SALES_ORDER_LIST_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  _count: { select: { deliveries: true, salesInvoices: true } },
} as const;

const SALES_ORDER_DETAIL_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  branch: { select: { id: true, code: true, name: true } },
  quotation: { select: { id: true, quotationNumber: true, status: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
  deliveries: { select: { id: true, deliveryNumber: true, status: true } },
  salesInvoices: { select: { id: true, invoiceNumber: true, status: true } },
} as const;

@Injectable()
export class SalesOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateSalesOrderDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.quotationId) {
        await this.requireQuotation(tx, dto.quotationId, companyId);
      }
      const taxMap = await resolveSalesRefs(tx, companyId, {
        customerId: dto.customerId,
        branchId: dto.branchId,
        variantIds: dto.items.map((item) => item.variantId),
        taxIds: dto.items.map((item) => item.taxId),
      });
      const totals = calculateTotals(dto.items, taxMap);
      const orderNumber = await this.docNumbers.next(tx, companyId, 'SO');
      const order = await tx.salesOrder.create({
        data: {
          companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          quotationId: dto.quotationId ?? null,
          orderNumber,
          orderDate: dto.orderDate ? new Date(dto.orderDate) : undefined,
          status: 'draft',
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: totals.discountAmount,
          totalAmount: totals.totalAmount,
          notes: dto.notes ?? null,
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
        include: SALES_ORDER_DETAIL_INCLUDE,
      });
      await this.audit.log({
        companyId,
        userId,
        tableName: 'sales_orders',
        recordId: order.id,
        action: 'insert',
        newData: { orderNumber, status: 'draft', quotationId: dto.quotationId ?? null },
      });
      return order;
    });
  }

  async createFromQuotation(
    tx: Tx,
    companyId: string,
    quotation: Quotation & { items: QuotationItem[] },
    userId: string,
  ) {
    const taxMap = await resolveSalesRefs(tx, companyId, {
      customerId: quotation.customerId,
      branchId: quotation.branchId,
      variantIds: quotation.items.map((item) => item.variantId),
      taxIds: quotation.items.map((item) => item.taxId),
    });
    const totals = calculateTotals(quotation.items, taxMap);
    const orderNumber = await this.docNumbers.next(tx, companyId, 'SO');
    const order = await tx.salesOrder.create({
      data: {
        companyId,
        branchId: quotation.branchId,
        customerId: quotation.customerId,
        quotationId: quotation.id,
        orderNumber,
        status: 'draft',
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        totalAmount: totals.totalAmount,
        createdBy: userId,
        items: {
          create: quotation.items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discountAmount: item.discountAmount,
            taxId: item.taxId,
            lineTotal: lineNetAmount(item),
          })),
        },
      },
      include: SALES_ORDER_DETAIL_INCLUDE,
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'sales_orders',
      recordId: order.id,
      action: 'insert',
      newData: { orderNumber, status: 'draft', quotationId: quotation.id },
    });
    return order;
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.SalesOrderWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: 'insensitive' as const } },
              { customer: { name: { contains: search, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.salesOrder.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'salesOrder', { orderNumber: 'desc' }),
        ...pageParams(pagination),
        include: SALES_ORDER_LIST_INCLUDE,
      }),
      this.prisma.salesOrder.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const order = await this.prisma.salesOrder.findFirst({
      where: { id, companyId },
      include: SALES_ORDER_DETAIL_INCLUDE,
    });
    if (!order) {
      throw new AppException('NOT_FOUND', 'Sales order not found', 404);
    }
    return order;
  }

  async update(id: string, companyId: string, dto: CreateSalesOrderDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findFirst({ where: { id, companyId } });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Sales order not found', 404);
      }
      if (order.status !== 'draft') {
        throw new AppException('INVALID_STATE', 'Only draft sales orders can be updated', 422);
      }
      if (dto.quotationId) {
        await this.requireQuotation(tx, dto.quotationId, companyId);
      }
      const taxMap = await resolveSalesRefs(tx, companyId, {
        customerId: dto.customerId,
        branchId: dto.branchId,
        variantIds: dto.items.map((item) => item.variantId),
        taxIds: dto.items.map((item) => item.taxId),
      });
      const totals = calculateTotals(dto.items, taxMap);

      await tx.salesOrderItem.deleteMany({ where: { salesOrderId: id } });
      const updated = await tx.salesOrder.update({
        where: { id },
        data: {
          customerId: dto.customerId,
          branchId: dto.branchId ?? null,
          quotationId: dto.quotationId ?? null,
          orderDate: dto.orderDate ? new Date(dto.orderDate) : undefined,
          notes: dto.notes ?? null,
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
        include: SALES_ORDER_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'sales_orders',
        recordId: id,
        action: 'update',
        oldData: { totalAmount: order.totalAmount.toString(), status: order.status },
        newData: { totalAmount: updated.totalAmount.toString(), status: updated.status },
      });
      return updated;
    });
  }

  async confirm(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'confirmed');
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findFirst({ where: { id, companyId } });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Sales order not found', 404);
      }
      assertTransition('sales_order', order.status, target);
      const updated = await tx.salesOrder.update({
        where: { id },
        data: { status: target },
        include: SALES_ORDER_DETAIL_INCLUDE,
      });
      return { result: updated, previousStatus: order.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'sales_orders',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: target },
    });
    return result;
  }

  private async requireQuotation(tx: Tx, quotationId: string, companyId: string) {
    const quotation = await tx.quotation.findFirst({ where: { id: quotationId, companyId } });
    if (!quotation) {
      throw new AppException('INVALID_REFERENCE', 'Quotation does not belong to this company', 400);
    }
    return quotation;
  }
}
