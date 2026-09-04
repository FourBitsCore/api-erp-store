import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccountingSettingsService } from '../accounting/accounting-settings.service';
import { JournalService } from '../accounting/journal.service';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierPaymentDto } from './dto/create-supplier-payment.dto';

const SUPPLIER_PAYMENT_LIST_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true } },
} as const;

const SUPPLIER_PAYMENT_DETAIL_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true, totalAmount: true, paidAmount: true } },
} as const;

const PAYABLE_INVOICE_STATUSES = ['posted', 'partially_paid'];

@Injectable()
export class SupplierPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journalService: JournalService,
    private readonly accountingSettings: AccountingSettingsService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateSupplierPaymentDto, userId: string, idempotencyKey?: string) {
    const { payment, journalNumber } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, 'POST /supplier-payments', this.idempotency.hashPayload(dto));
      }

      const supplier = await tx.supplier.findFirst({
        where: { id: dto.supplierId, companyId, status: 'active' },
      });
      if (!supplier) {
        throw new AppException('INVALID_REFERENCE', 'Supplier does not belong to the active company', 400);
      }

      const amount = toDecimal(dto.amount);
      if (amount.lte(0)) {
        throw new AppException('INVALID_AMOUNT', 'Payment amount must be greater than zero', 422);
      }

      let invoice = null;
      if (dto.invoiceId) {
        invoice = await tx.purchaseInvoice.findFirst({ where: { id: dto.invoiceId, companyId } });
        if (!invoice) {
          throw new AppException('NOT_FOUND', 'Purchase invoice not found', 404);
        }
        if (!PAYABLE_INVOICE_STATUSES.includes(invoice.status)) {
          throw new AppException('INVALID_STATE', 'Payments can only be applied to posted or partially paid invoices', 422);
        }
        if (invoice.supplierId !== dto.supplierId) {
          throw new AppException('INVALID_REFERENCE', 'Invoice does not belong to this supplier', 400);
        }
        const remaining = toDecimal(invoice.totalAmount).minus(toDecimal(invoice.paidAmount));
        if (amount.gt(remaining)) {
          throw new AppException('OVERPAYMENT', 'Payment amount exceeds the remaining invoice amount', 422, {
            invoiceId: invoice.id,
            totalAmount: invoice.totalAmount.toString(),
            paidAmount: invoice.paidAmount.toString(),
            remaining: remaining.toString(),
          });
        }
      }

      const apAccountId = await this.accountingSettings.requireAccount(companyId, 'apAccountId', tx);
      const cashAccountId = await this.accountingSettings.requireAccount(companyId, 'cashAccountId', tx);

      const paymentNumber = await this.docNumbers.next(tx, companyId, 'SP');
      const payment = await tx.supplierPayment.create({
        data: {
          companyId,
          supplierId: dto.supplierId,
          invoiceId: dto.invoiceId ?? null,
          paymentNumber,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : undefined,
          amount,
          paymentMethod: dto.paymentMethod,
          referenceNumber: dto.referenceNumber ?? null,
          status: 'posted',
        },
        include: SUPPLIER_PAYMENT_DETAIL_INCLUDE,
      });

      if (invoice) {
        const newPaid = toDecimal(invoice.paidAmount).plus(amount);
        const target = newPaid.eq(toDecimal(invoice.totalAmount)) ? 'paid' : 'partially_paid';
        assertTransition('purchase_invoice', invoice.status, target);
        await tx.purchaseInvoice.update({
          where: { id: invoice.id },
          data: { paidAmount: newPaid, status: target },
        });
      }

      const journal = await this.journalService.postJournal(tx, {
        companyId,
        date: payment.paymentDate,
        description: `Supplier payment ${paymentNumber}`,
        referenceType: 'supplier_payment',
        referenceId: payment.id,
        createdBy: userId,
        lines: [
          { accountId: apAccountId, debit: amount.toString(), supplierId: dto.supplierId },
          { accountId: cashAccountId, credit: amount.toString() },
        ],
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, 'POST /supplier-payments', this.idempotency.hashPayload(dto));
      }
      return { payment, journalNumber: journal.journalNumber };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'supplier_payments',
      recordId: payment.id,
      action: 'insert',
      newData: { paymentNumber: payment.paymentNumber, status: 'posted', amount: dto.amount, invoiceId: dto.invoiceId ?? null, journalNumber },
    });
    return payment;
  }

  async list(companyId: string, pagination: PaginationDto) {
    const where: Prisma.SupplierPaymentWhereInput = { companyId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.supplierPayment.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'supplierPayment', { paymentNumber: 'desc' }),
        ...pageParams(pagination),
        include: SUPPLIER_PAYMENT_LIST_INCLUDE,
      }),
      this.prisma.supplierPayment.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const payment = await this.prisma.supplierPayment.findFirst({
      where: { id, companyId },
      include: SUPPLIER_PAYMENT_DETAIL_INCLUDE,
    });
    if (!payment) {
      throw new AppException('NOT_FOUND', 'Supplier payment not found', 404);
    }
    return payment;
  }

  async void(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { payment, reversalNumber } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /supplier-payments/${id}/void`, idempotencyKey);
      }

      const payment = await tx.supplierPayment.findFirst({ where: { id, companyId } });
      if (!payment) {
        throw new AppException('NOT_FOUND', 'Supplier payment not found', 404);
      }
      assertTransition('payment', payment.status, 'void');

      if (payment.invoiceId) {
        const invoice = await tx.purchaseInvoice.findFirst({
          where: { id: payment.invoiceId, companyId },
        });
        if (!invoice) {
          throw new AppException('NOT_FOUND', 'Purchase invoice not found', 404);
        }
        if (invoice.status === 'void') {
          throw new AppException('INVALID_STATE', 'Cannot void a payment applied to a voided invoice', 422);
        }
        const newPaid = toDecimal(invoice.paidAmount).minus(toDecimal(payment.amount));
        const target = newPaid.gt(0) ? 'partially_paid' : 'posted';
        await tx.purchaseInvoice.update({
          where: { id: invoice.id },
          data: { paidAmount: newPaid, status: target },
        });
      }

      const journal = await tx.journalEntry.findFirst({
        where: { companyId, referenceType: 'supplier_payment', referenceId: payment.id },
        orderBy: { createdAt: 'desc' },
      });
      if (!journal) {
        throw new AppException('INVALID_STATE', 'Posted journal entry for this payment not found', 422);
      }
      const reversal = await this.journalService.postReversal(tx, journal.id, companyId, userId);

      const voided = await tx.supplierPayment.update({
        where: { id: payment.id },
        data: { status: 'void' },
        include: SUPPLIER_PAYMENT_DETAIL_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /supplier-payments/${id}/void`, idempotencyKey);
      }
      return { payment: voided, reversalNumber: reversal.journalNumber };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'supplier_payments',
      recordId: id,
      action: 'update',
      oldData: { status: 'posted' },
      newData: { status: 'void', reversalJournalNumber: reversalNumber },
    });
    return payment;
  }
}
