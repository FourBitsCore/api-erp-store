import { Injectable } from '@nestjs/common';
import { SalesInvoice } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { AccountingSettingsService } from '../accounting/accounting-settings.service';
import { JournalService } from '../accounting/journal.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerPaymentDto } from './dto/create-customer-payment.dto';

const CUSTOMER_PAYMENT_INCLUDE = {
  customer: { select: { id: true, code: true, name: true } },
  invoice: { select: { id: true, invoiceNumber: true, status: true } },
} as const;

function startOfToday(): Date {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return today;
}

@Injectable()
export class CustomerPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journalService: JournalService,
    private readonly accountingSettings: AccountingSettingsService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateCustomerPaymentDto, userId: string, idempotencyKey?: string) {
    const requestHash = this.idempotency.hashPayload(dto);
    const { payment, invoiceStatus } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, 'POST /customer-payments', requestHash);
      }

      const amount = toDecimal(dto.amount);
      if (amount.lte(0)) {
        throw new AppException('INVALID_AMOUNT', 'Payment amount must be greater than zero', 422);
      }
      const customer = await tx.customer.findFirst({
        where: { id: dto.customerId, companyId, status: 'active' },
      });
      if (!customer) {
        throw new AppException('INVALID_REFERENCE', 'Customer does not belong to the active company', 400);
      }

      let invoice: SalesInvoice | null = null;
      if (dto.invoiceId) {
        invoice = await tx.salesInvoice.findFirst({ where: { id: dto.invoiceId, companyId } });
        if (!invoice) {
          throw new AppException('NOT_FOUND', 'Sales invoice not found', 404);
        }
        if (invoice.status !== 'posted' && invoice.status !== 'partially_paid') {
          throw new AppException('INVALID_STATE', 'Payments can only be applied to posted or partially paid invoices', 422, {
            invoiceStatus: invoice.status,
          });
        }
        if (invoice.customerId !== dto.customerId) {
          throw new AppException('INVALID_REFERENCE', 'Invoice does not belong to this customer', 400, {
            invoiceId: invoice.id,
          });
        }
        const outstanding = invoice.totalAmount.minus(invoice.paidAmount);
        if (amount.gt(outstanding)) {
          throw new AppException('OVERPAYMENT', 'Payment amount exceeds the outstanding invoice amount', 422, {
            invoiceId: invoice.id,
            outstanding: outstanding.toString(),
            amount: amount.toString(),
          });
        }
      }

      const paymentNumber = await this.docNumbers.next(tx, companyId, 'CP');
      const created = await tx.customerPayment.create({
        data: {
          companyId,
          customerId: dto.customerId,
          invoiceId: dto.invoiceId ?? null,
          paymentNumber,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : startOfToday(),
          amount,
          paymentMethod: dto.paymentMethod,
          referenceNumber: dto.referenceNumber ?? null,
          status: 'posted',
        },
        include: CUSTOMER_PAYMENT_INCLUDE,
      });

      let invoiceStatus: string | null = null;
      if (invoice) {
        const paidAmount = invoice.paidAmount.plus(amount);
        invoiceStatus = paidAmount.equals(invoice.totalAmount) ? 'paid' : 'partially_paid';
        assertTransition('sales_invoice', invoice.status, invoiceStatus);
        await tx.salesInvoice.update({
          where: { id: invoice.id },
          data: { paidAmount, status: invoiceStatus },
        });
      }

      const cashAccountId = await this.accountingSettings.requireAccount(companyId, 'cashAccountId', tx);
      const arAccountId = await this.accountingSettings.requireAccount(companyId, 'arAccountId', tx);
      await this.journalService.postJournal(tx, {
        companyId,
        date: created.paymentDate,
        description: `Customer payment ${paymentNumber}`,
        referenceType: 'customer_payment',
        referenceId: created.id,
        createdBy: userId,
        lines: [
          { accountId: cashAccountId, debit: amount.toString(), description: 'Cash receipt' },
          { accountId: arAccountId, credit: amount.toString(), description: 'Accounts receivable', customerId: dto.customerId },
        ],
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, 'POST /customer-payments', requestHash);
      }
      return { payment: created, invoiceStatus };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'customer_payments',
      recordId: payment.id,
      action: 'insert',
      newData: {
        paymentNumber: payment.paymentNumber,
        status: 'posted',
        amount: dto.amount,
        invoiceId: dto.invoiceId ?? null,
        invoiceStatus,
      },
    });
    return payment;
  }

  async list(companyId: string, pagination: PaginationDto) {
    const where = { companyId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customerPayment.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'customerPayment', { paymentNumber: 'desc' }),
        ...pageParams(pagination),
        include: CUSTOMER_PAYMENT_INCLUDE,
      }),
      this.prisma.customerPayment.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const payment = await this.prisma.customerPayment.findFirst({
      where: { id, companyId },
      include: CUSTOMER_PAYMENT_INCLUDE,
    });
    if (!payment) {
      throw new AppException('NOT_FOUND', 'Customer payment not found', 404);
    }
    return payment;
  }

  async void(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { result, previousStatus, invoiceStatus } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /customer-payments/${id}/void`, idempotencyKey);
      }

      const payment = await tx.customerPayment.findFirst({ where: { id, companyId } });
      if (!payment) {
        throw new AppException('NOT_FOUND', 'Customer payment not found', 404);
      }
      assertTransition('payment', payment.status, 'void');

      let invoiceStatus: string | null = null;
      if (payment.invoiceId) {
        const invoice = await tx.salesInvoice.findFirst({ where: { id: payment.invoiceId, companyId } });
        if (!invoice) {
          throw new AppException('NOT_FOUND', 'Sales invoice not found', 404);
        }
        if (invoice.status === 'void') {
          throw new AppException('INVALID_STATE', 'Cannot void a payment applied to a voided invoice', 422, {
            invoiceId: invoice.id,
          });
        }
        const paidAmount = invoice.paidAmount.minus(payment.amount);
        invoiceStatus = paidAmount.gt(0) ? 'partially_paid' : 'posted';
        await tx.salesInvoice.update({
          where: { id: invoice.id },
          data: { paidAmount, status: invoiceStatus },
        });
      }

      const cashAccountId = await this.accountingSettings.requireAccount(companyId, 'cashAccountId', tx);
      const arAccountId = await this.accountingSettings.requireAccount(companyId, 'arAccountId', tx);
      await this.journalService.postJournal(tx, {
        companyId,
        date: payment.paymentDate,
        description: `Void of customer payment ${payment.paymentNumber}`,
        referenceType: 'customer_payment_void',
        referenceId: payment.id,
        createdBy: userId,
        lines: [
          { accountId: arAccountId, debit: payment.amount.toString(), description: 'Accounts receivable', customerId: payment.customerId },
          { accountId: cashAccountId, credit: payment.amount.toString(), description: 'Cash reversal' },
        ],
      });

      const updated = await tx.customerPayment.update({
        where: { id },
        data: { status: 'void' },
        include: CUSTOMER_PAYMENT_INCLUDE,
      });

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /customer-payments/${id}/void`, idempotencyKey);
      }
      return { result: updated, previousStatus: payment.status, invoiceStatus };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'customer_payments',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: 'void', invoiceStatus },
    });
    return result;
  }
}
