import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { AccountingSettingsService } from '../accounting/accounting-settings.service';
import { JournalLineInput, JournalService } from '../accounting/journal.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSalesInvoiceDto } from './dto/create-sales-invoice.dto';
import { calculateTotals, lineNetAmount, TotalsItemInput } from './utils/totals';
import { resolveSalesRefs } from './utils/refs';

type InvoiceItemInput = TotalsItemInput & { variantId: string };

const SALES_INVOICE_LIST_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  _count: { select: { items: true } },
} as const;

const SALES_INVOICE_DETAIL_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  branch: { select: { id: true, code: true, name: true } },
  salesOrder: { select: { id: true, orderNumber: true, status: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

@Injectable()
export class SalesInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journalService: JournalService,
    private readonly accountingSettings: AccountingSettingsService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateSalesInvoiceDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      let orderItems: InvoiceItemInput[] | null = null;
      if (dto.salesOrderId) {
        const order = await tx.salesOrder.findFirst({
          where: { id: dto.salesOrderId, companyId },
          include: { items: true },
        });
        if (!order) {
          throw new AppException('NOT_FOUND', 'Sales order not found', 404);
        }
        if (order.status === 'cancelled') {
          throw new AppException('INVALID_STATE', 'Cannot create an invoice from a cancelled sales order', 422, {
            salesOrderStatus: order.status,
          });
        }
        orderItems = order.items;
      }
      const items: InvoiceItemInput[] | undefined = dto.items ?? orderItems ?? undefined;
      if (!items || items.length === 0) {
        throw new AppException('INVALID_INPUT', 'Items are required when the invoice does not reference a sales order', 422);
      }

      const taxMap = await resolveSalesRefs(tx, companyId, {
        customerId: dto.customerId,
        branchId: dto.branchId,
        variantIds: items.map((item) => item.variantId),
        taxIds: items.map((item) => item.taxId),
      });
      const totals = calculateTotals(items, taxMap);
      const invoiceNumber = await this.docNumbers.next(tx, companyId, 'SI');
      const invoice = await tx.salesInvoice.create({
        data: {
          companyId,
          branchId: dto.branchId ?? null,
          customerId: dto.customerId,
          salesOrderId: dto.salesOrderId ?? null,
          invoiceNumber,
          invoiceDate: dto.invoiceDate ? new Date(dto.invoiceDate) : undefined,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          status: 'draft',
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          discountAmount: totals.discountAmount,
          totalAmount: totals.totalAmount,
          createdBy: userId,
          items: {
            create: items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
              unitPrice: toDecimal(item.unitPrice),
              discountAmount: item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0),
              taxId: item.taxId ?? null,
              lineTotal: lineNetAmount(item),
            })),
          },
        },
        include: SALES_INVOICE_DETAIL_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'sales_invoices',
        recordId: invoice.id,
        action: 'insert',
        newData: {
          invoiceNumber,
          status: 'draft',
          totalAmount: totals.totalAmount.toString(),
          salesOrderId: dto.salesOrderId ?? null,
        },
      });
      return invoice;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.SalesInvoiceWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { invoiceNumber: { contains: search, mode: 'insensitive' as const } },
              { customer: { name: { contains: search, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.salesInvoice.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'salesInvoice', { invoiceNumber: 'desc' }),
        ...pageParams(pagination),
        include: SALES_INVOICE_LIST_INCLUDE,
      }),
      this.prisma.salesInvoice.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const invoice = await this.prisma.salesInvoice.findFirst({
      where: { id, companyId },
      include: SALES_INVOICE_DETAIL_INCLUDE,
    });
    if (!invoice) {
      throw new AppException('NOT_FOUND', 'Sales invoice not found', 404);
    }
    return invoice;
  }

  async post(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /sales-invoices/${id}/post`, idempotencyKey);
      }

      const invoice = await tx.salesInvoice.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!invoice) {
        throw new AppException('NOT_FOUND', 'Sales invoice not found', 404);
      }
      assertTransition('sales_invoice', invoice.status, 'posted');

      const taxIds = [
        ...new Set(invoice.items.map((item) => item.taxId).filter((taxId): taxId is string => Boolean(taxId))),
      ];
      const taxes = await tx.tax.findMany({ where: { companyId, id: { in: taxIds } } });
      const taxMap = new Map(taxes.map((tax) => [tax.id, tax]));
      const totals = calculateTotals(invoice.items, taxMap);

      const arAccountId = await this.accountingSettings.requireAccount(companyId, 'arAccountId', tx);
      const revenueAccountId = await this.accountingSettings.requireAccount(companyId, 'revenueAccountId', tx);
      const taxAccountId = await this.accountingSettings.requireAccount(companyId, 'taxAccountId', tx);

      const lines: JournalLineInput[] = [];
      if (totals.totalAmount.gt(0)) {
        lines.push({
          accountId: arAccountId,
          debit: totals.totalAmount.toString(),
          description: 'Accounts receivable',
          customerId: invoice.customerId,
        });
      }
      if (totals.revenueNet.gt(0)) {
        lines.push({
          accountId: revenueAccountId,
          credit: totals.revenueNet.toString(),
          description: 'Sales revenue',
        });
      }
      if (totals.taxAmount.gt(0)) {
        lines.push({
          accountId: taxAccountId,
          credit: totals.taxAmount.toString(),
          description: 'Sales tax',
        });
      }

      await this.journalService.postJournal(tx, {
        companyId,
        date: invoice.invoiceDate,
        description: `Sales invoice ${invoice.invoiceNumber}`,
        referenceType: 'sales_invoice',
        referenceId: invoice.id,
        createdBy: userId,
        lines,
      });

      const updated = await tx.salesInvoice.update({
        where: { id },
        data: { status: 'posted' },
        include: SALES_INVOICE_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /sales-invoices/${id}/post`, idempotencyKey);
      }
      return { result: updated, previousStatus: invoice.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'sales_invoices',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: 'posted' },
    });
    return result;
  }

  async void(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /sales-invoices/${id}/void`, idempotencyKey);
      }

      const invoice = await tx.salesInvoice.findFirst({ where: { id, companyId } });
      if (!invoice) {
        throw new AppException('NOT_FOUND', 'Sales invoice not found', 404);
      }
      assertTransition('sales_invoice', invoice.status, 'void');
      if (invoice.paidAmount.gt(0)) {
        throw new AppException('PAYMENT_APPLIED', 'Invoice has payments applied and cannot be voided', 422, {
          invoiceId: invoice.id,
          paidAmount: invoice.paidAmount.toString(),
        });
      }

      const original = await tx.journalEntry.findFirst({
        where: { companyId, referenceType: 'sales_invoice', referenceId: invoice.id, status: 'posted' },
        include: { lines: true },
      });
      if (original) {
        await this.journalService.postJournal(tx, {
          companyId,
          date: original.journalDate,
          description: `Void of sales invoice ${invoice.invoiceNumber}`,
          referenceType: 'sales_invoice_void',
          referenceId: invoice.id,
          createdBy: userId,
          lines: original.lines.map((line) => ({
            accountId: line.accountId,
            debit: line.credit.toString(),
            credit: line.debit.toString(),
            description: line.description ?? undefined,
            customerId: line.customerId ?? undefined,
          })),
        });
      }

      const updated = await tx.salesInvoice.update({
        where: { id },
        data: { status: 'void' },
        include: SALES_INVOICE_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /sales-invoices/${id}/void`, idempotencyKey);
      }
      return { result: updated, previousStatus: invoice.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'sales_invoices',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: 'void' },
    });
    return result;
  }
}
