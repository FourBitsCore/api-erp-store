import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { SalesOrdersService } from './sales-orders.service';
import { calculateTotals, lineNetAmount } from './utils/totals';
import { resolveSalesRefs } from './utils/refs';

const QUOTATION_LIST_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  _count: { select: { items: true } },
} as const;

const QUOTATION_DETAIL_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  branch: { select: { id: true, code: true, name: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

@Injectable()
export class QuotationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salesOrdersService: SalesOrdersService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateQuotationDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const taxMap = await resolveSalesRefs(tx, companyId, {
        customerId: dto.customerId,
        branchId: dto.branchId,
        variantIds: dto.items.map((item) => item.variantId),
        taxIds: dto.items.map((item) => item.taxId),
      });
      const totals = calculateTotals(dto.items, taxMap);
      const quotationNumber = await this.docNumbers.next(tx, companyId, 'QT');
      const quotation = await tx.quotation.create({
        data: {
          companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          quotationNumber,
          quotationDate: dto.quotationDate ? new Date(dto.quotationDate) : undefined,
          validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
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
              description: item.description ?? null,
              quantity: toDecimal(item.quantity),
              unitPrice: toDecimal(item.unitPrice),
              discountAmount: item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0),
              taxId: item.taxId ?? null,
              lineTotal: lineNetAmount(item),
            })),
          },
        },
        include: QUOTATION_DETAIL_INCLUDE,
      });
      await this.audit.log({
        companyId,
        userId,
        tableName: 'quotations',
        recordId: quotation.id,
        action: 'insert',
        newData: { quotationNumber, status: 'draft', totalAmount: totals.totalAmount.toString() },
      });
      return quotation;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.QuotationWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { quotationNumber: { contains: search, mode: 'insensitive' as const } },
              { customer: { name: { contains: search, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.quotation.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'quotation', { quotationNumber: 'desc' }),
        ...pageParams(pagination),
        include: QUOTATION_LIST_INCLUDE,
      }),
      this.prisma.quotation.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const quotation = await this.prisma.quotation.findFirst({
      where: { id, companyId },
      include: QUOTATION_DETAIL_INCLUDE,
    });
    if (!quotation) {
      throw new AppException('NOT_FOUND', 'Quotation not found', 404);
    }
    return quotation;
  }

  async update(id: string, companyId: string, dto: CreateQuotationDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const quotation = await tx.quotation.findFirst({ where: { id, companyId } });
      if (!quotation) {
        throw new AppException('NOT_FOUND', 'Quotation not found', 404);
      }
      if (quotation.status !== 'draft') {
        throw new AppException('INVALID_STATE', 'Only draft quotations can be updated', 422);
      }
      const taxMap = await resolveSalesRefs(tx, companyId, {
        customerId: dto.customerId,
        branchId: dto.branchId,
        variantIds: dto.items.map((item) => item.variantId),
        taxIds: dto.items.map((item) => item.taxId),
      });
      const totals = calculateTotals(dto.items, taxMap);

      await tx.quotationItem.deleteMany({ where: { quotationId: id } });
      const updated = await tx.quotation.update({
        where: { id },
        data: {
          customerId: dto.customerId,
          branchId: dto.branchId ?? null,
          quotationDate: dto.quotationDate ? new Date(dto.quotationDate) : undefined,
          validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
          notes: dto.notes ?? null,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: totals.discountAmount,
          totalAmount: totals.totalAmount,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              description: item.description ?? null,
              quantity: toDecimal(item.quantity),
              unitPrice: toDecimal(item.unitPrice),
              discountAmount: item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0),
              taxId: item.taxId ?? null,
              lineTotal: lineNetAmount(item),
            })),
          },
        },
        include: QUOTATION_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'quotations',
        recordId: id,
        action: 'update',
        oldData: { totalAmount: quotation.totalAmount.toString(), status: quotation.status },
        newData: { totalAmount: updated.totalAmount.toString(), status: updated.status },
      });
      return updated;
    });
  }

  async send(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'sent');
  }

  async accept(id: string, companyId: string, userId: string) {
    const { quotation: updated, order } = await this.prisma.$transaction(async (tx) => {
      const quotation = await tx.quotation.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!quotation) {
        throw new AppException('NOT_FOUND', 'Quotation not found', 404);
      }
      assertTransition('quotation', quotation.status, 'accepted');

      if (quotation.validUntil) {
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        if (quotation.validUntil < today) {
          throw new AppException('QUOTATION_EXPIRED', 'Quotation validity period has ended', 422, {
            validUntil: quotation.validUntil.toISOString().slice(0, 10),
          });
        }
      }

      const existing = await tx.salesOrder.findFirst({ where: { quotationId: id, companyId } });
      if (existing) {
        throw new AppException('QUOTATION_ALREADY_CONVERTED', 'Quotation has already been converted to a sales order', 409, {
          salesOrderId: existing.id,
          orderNumber: existing.orderNumber,
        });
      }

      const order = await this.salesOrdersService.createFromQuotation(tx, companyId, quotation, userId);
      const updatedQuotation = await tx.quotation.update({
        where: { id },
        data: { status: 'accepted' },
        include: QUOTATION_DETAIL_INCLUDE,
      });
      return { quotation: updatedQuotation, order };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'quotations',
      recordId: id,
      action: 'update',
      newData: { status: 'accepted', salesOrderId: order.id, orderNumber: order.orderNumber },
    });
    return updated;
  }

  async reject(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'rejected');
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      const quotation = await tx.quotation.findFirst({ where: { id, companyId } });
      if (!quotation) {
        throw new AppException('NOT_FOUND', 'Quotation not found', 404);
      }
      assertTransition('quotation', quotation.status, target);
      const updated = await tx.quotation.update({
        where: { id },
        data: { status: target },
        include: QUOTATION_DETAIL_INCLUDE,
      });
      return { result: updated, previousStatus: quotation.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'quotations',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: target },
    });
    return result;
  }
}
