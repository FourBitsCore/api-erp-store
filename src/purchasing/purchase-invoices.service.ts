import { Injectable } from '@nestjs/common';
import { Prisma, PurchaseOrder, PurchaseOrderItem } from '@prisma/client';
import { AccountingSettingsService } from '../accounting/accounting-settings.service';
import { JournalLineInput, JournalService } from '../accounting/journal.service';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePurchaseInvoiceDto } from './dto/create-purchase-invoice.dto';
import { calculateTotals, lineNetAmount, PurchaseTotalsItemInput } from './utils/totals';
import { resolvePurchaseRefs, resolveTaxMap } from './utils/refs';

const PURCHASE_INVOICE_LIST_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  purchaseOrder: { select: { id: true, orderNumber: true, status: true } },
  _count: { select: { items: true, supplierPayments: true } },
} as const;

const PURCHASE_INVOICE_DETAIL_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  purchaseOrder: { select: { id: true, orderNumber: true, status: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
  supplierPayments: { select: { id: true, paymentNumber: true, paymentDate: true, amount: true, status: true } },
} as const;

@Injectable()
export class PurchaseInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journalService: JournalService,
    private readonly accountingSettings: AccountingSettingsService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreatePurchaseInvoiceDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      let order: (PurchaseOrder & { items: PurchaseOrderItem[] }) | null = null;
      if (dto.purchaseOrderId) {
        order = await tx.purchaseOrder.findFirst({
          where: { id: dto.purchaseOrderId, companyId },
          include: { items: true },
        });
        if (!order) {
          throw new AppException('INVALID_REFERENCE', 'Purchase order does not belong to this company', 400);
        }
        if (order.status === 'cancelled') {
          throw new AppException('INVALID_STATE', 'Cannot invoice a cancelled purchase order', 422);
        }
      }

      if (!dto.items && !order) {
        throw new AppException('INVALID_INPUT', 'Items are required when purchaseOrderId is not provided', 422);
      }

      const lines: (PurchaseTotalsItemInput & { variantId: string })[] = dto.items
        ? dto.items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discountAmount: item.discountAmount,
            taxId: item.taxId,
          }))
        : order!.items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discountAmount: item.discountAmount,
            taxId: item.taxId,
          }));

      const taxMap = await resolvePurchaseRefs(tx, companyId, {
        supplierId: dto.supplierId,
        branchId: null,
        variantIds: lines.map((line) => line.variantId),
        taxIds: lines.map((line) => line.taxId),
      });
      const totals = calculateTotals(lines, taxMap);

      const invoiceNumber = await this.docNumbers.next(tx, companyId, 'PI');
      const invoice = await tx.purchaseInvoice.create({
        data: {
          companyId,
          supplierId: dto.supplierId,
          purchaseOrderId: dto.purchaseOrderId ?? null,
          invoiceNumber,
          supplierInvoiceNumber: dto.supplierInvoiceNumber ?? null,
          invoiceDate: dto.invoiceDate ? new Date(dto.invoiceDate) : undefined,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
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
              discountAmount: line.discountAmount != null ? toDecimal(line.discountAmount) : toDecimal(0),
              taxId: line.taxId ?? null,
              lineTotal: lineNetAmount(line),
            })),
          },
        },
        include: PURCHASE_INVOICE_DETAIL_INCLUDE,
      });
      await this.audit.log({
        companyId,
        userId,
        tableName: 'purchase_invoices',
        recordId: invoice.id,
        action: 'insert',
        newData: { invoiceNumber, status: 'draft', purchaseOrderId: dto.purchaseOrderId ?? null, totalAmount: totals.totalAmount.toString() },
      });
      return invoice;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.PurchaseInvoiceWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { invoiceNumber: { contains: search, mode: 'insensitive' as const } },
              { supplierInvoiceNumber: { contains: search, mode: 'insensitive' as const } },
              { supplier: { name: { contains: search, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.purchaseInvoice.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'purchaseInvoice', { invoiceNumber: 'desc' }),
        ...pageParams(pagination),
        include: PURCHASE_INVOICE_LIST_INCLUDE,
      }),
      this.prisma.purchaseInvoice.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const invoice = await this.prisma.purchaseInvoice.findFirst({
      where: { id, companyId },
      include: PURCHASE_INVOICE_DETAIL_INCLUDE,
    });
    if (!invoice) {
      throw new AppException('NOT_FOUND', 'Purchase invoice not found', 404);
    }
    return invoice;
  }

  async post(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { invoice, journalNumber } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /purchase-invoices/${id}/post`, idempotencyKey);
      }

      const invoice = await tx.purchaseInvoice.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!invoice) {
        throw new AppException('NOT_FOUND', 'Purchase invoice not found', 404);
      }
      assertTransition('purchase_invoice', invoice.status, 'posted');

      const grIrAccountId = await this.accountingSettings.requireAccount(companyId, 'grIrAccountId', tx);
      const apAccountId = await this.accountingSettings.requireAccount(companyId, 'apAccountId', tx);
      const taxAccountId = await this.accountingSettings.requireAccount(companyId, 'taxAccountId', tx);

      const taxMap = await resolveTaxMap(tx, companyId, invoice.items.map((item) => item.taxId));
      const totals = calculateTotals(invoice.items, taxMap);

      const lines: JournalLineInput[] = [];
      if (totals.expenseNet.gt(0)) {
        lines.push({ accountId: grIrAccountId, debit: totals.expenseNet.toString() });
      }
      if (totals.taxAmount.gt(0)) {
        lines.push({ accountId: taxAccountId, debit: totals.taxAmount.toString() });
      }
      lines.push({ accountId: apAccountId, credit: totals.totalAmount.toString(), supplierId: invoice.supplierId });

      const journal = await this.journalService.postJournal(tx, {
        companyId,
        date: invoice.invoiceDate,
        description: `Purchase invoice ${invoice.invoiceNumber}`,
        referenceType: 'purchase_invoice',
        referenceId: invoice.id,
        createdBy: userId,
        lines,
      });

      const posted = await tx.purchaseInvoice.update({
        where: { id: invoice.id },
        data: { status: 'posted' },
        include: PURCHASE_INVOICE_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /purchase-invoices/${id}/post`, idempotencyKey);
      }
      return { invoice: posted, journalNumber: journal.journalNumber };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'purchase_invoices',
      recordId: id,
      action: 'update',
      newData: { status: 'posted', journalNumber },
    });
    return invoice;
  }

  async void(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { invoice, reversalNumber } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /purchase-invoices/${id}/void`, idempotencyKey);
      }

      const invoice = await tx.purchaseInvoice.findFirst({ where: { id, companyId } });
      if (!invoice) {
        throw new AppException('NOT_FOUND', 'Purchase invoice not found', 404);
      }
      if (invoice.paidAmount.gt(0)) {
        throw new AppException('PAYMENT_APPLIED', 'Cannot void an invoice with payments applied', 422, {
          paidAmount: invoice.paidAmount.toString(),
        });
      }
      if (invoice.status !== 'posted') {
        throw new AppException('INVALID_STATE', 'Only posted purchase invoices can be voided', 422);
      }
      assertTransition('purchase_invoice', invoice.status, 'void');

      const journal = await tx.journalEntry.findFirst({
        where: { companyId, referenceType: 'purchase_invoice', referenceId: invoice.id },
        orderBy: { createdAt: 'desc' },
      });
      if (!journal) {
        throw new AppException('INVALID_STATE', 'Posted journal entry for this invoice not found', 422);
      }
      const reversal = await this.journalService.postReversal(tx, journal.id, companyId, userId);

      const voided = await tx.purchaseInvoice.update({
        where: { id: invoice.id },
        data: { status: 'void' },
        include: PURCHASE_INVOICE_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /purchase-invoices/${id}/void`, idempotencyKey);
      }
      return { invoice: voided, reversalNumber: reversal.journalNumber };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'purchase_invoices',
      recordId: id,
      action: 'update',
      oldData: { status: 'posted' },
      newData: { status: 'void', reversalJournalNumber: reversalNumber },
    });
    return invoice;
  }
}
