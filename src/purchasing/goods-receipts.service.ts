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
import { StockService } from '../inventory/stock.service';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';
import { CreateGoodsReceiptDto } from './dto/create-goods-receipt.dto';

const GOODS_RECEIPT_LIST_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  purchaseOrder: { select: { id: true, orderNumber: true, status: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  _count: { select: { items: true } },
} as const;

const GOODS_RECEIPT_DETAIL_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  purchaseOrder: { select: { id: true, orderNumber: true, status: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

const POSTABLE_ORDER_STATUSES = ['approved', 'partially_received'];

@Injectable()
export class GoodsReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly journalService: JournalService,
    private readonly accountingSettings: AccountingSettingsService,
    private readonly docNumbers: DocNumberService,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateGoodsReceiptDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findFirst({
        where: { id: dto.purchaseOrderId, companyId },
        include: { items: true },
      });
      if (!order) {
        throw new AppException('NOT_FOUND', 'Purchase order not found', 404);
      }
      if (!POSTABLE_ORDER_STATUSES.includes(order.status)) {
        throw new AppException(
          'INVALID_STATE',
          'Goods receipts can only be created for approved or partially received purchase orders',
          422,
        );
      }

      const warehouse = await tx.warehouse.findFirst({
        where: { id: dto.warehouseId, companyId, status: 'active' },
      });
      if (!warehouse) {
        throw new AppException('INVALID_REFERENCE', 'Warehouse does not belong to the active company', 400);
      }

      const orderedByVariant = new Map<string, ReturnType<typeof toDecimal>>();
      for (const line of order.items) {
        orderedByVariant.set(
          line.variantId,
          (orderedByVariant.get(line.variantId) ?? toDecimal(0)).plus(line.quantity),
        );
      }

      const requestedByVariant = new Map<string, ReturnType<typeof toDecimal>>();
      for (const item of dto.items) {
        if (!orderedByVariant.has(item.variantId)) {
          throw new AppException('INVALID_REFERENCE', `Variant ${item.variantId} is not on the purchase order`, 400);
        }
        requestedByVariant.set(
          item.variantId,
          (requestedByVariant.get(item.variantId) ?? toDecimal(0)).plus(toDecimal(item.quantity)),
        );
      }

      const receivedItems = await tx.goodsReceiptItem.findMany({
        where: { receipt: { purchaseOrderId: order.id, companyId, status: 'posted' } },
        select: { variantId: true, quantity: true },
      });
      const receivedByVariant = new Map<string, ReturnType<typeof toDecimal>>();
      for (const item of receivedItems) {
        receivedByVariant.set(
          item.variantId,
          (receivedByVariant.get(item.variantId) ?? toDecimal(0)).plus(item.quantity),
        );
      }

      for (const [variantId, requested] of requestedByVariant) {
        const ordered = orderedByVariant.get(variantId) ?? toDecimal(0);
        const received = receivedByVariant.get(variantId) ?? toDecimal(0);
        if (received.plus(requested).gt(ordered)) {
          throw new AppException(
            'OVER_RECEIPT',
            'Receipt quantity exceeds the remaining quantity on the purchase order',
            422,
            {
              variantId,
              ordered: ordered.toString(),
              received: received.toString(),
              requested: requested.toString(),
            },
          );
        }
      }

      const receiptNumber = await this.docNumbers.next(tx, companyId, 'GR');
      const receipt = await tx.goodsReceipt.create({
        data: {
          companyId,
          supplierId: order.supplierId,
          purchaseOrderId: order.id,
          warehouseId: warehouse.id,
          receiptNumber,
          receiptDate: dto.receiptDate ? new Date(dto.receiptDate) : undefined,
          status: 'draft',
          createdBy: userId,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
              unitCost: toDecimal(item.unitCost),
              batchId: item.batchId ?? null,
              serialId: item.serialId ?? null,
            })),
          },
        },
        include: GOODS_RECEIPT_DETAIL_INCLUDE,
      });
      await this.audit.log({
        companyId,
        userId,
        tableName: 'goods_receipts',
        recordId: receipt.id,
        action: 'insert',
        newData: { receiptNumber, status: 'draft', purchaseOrderId: order.id },
      });
      return receipt;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.GoodsReceiptWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search ? { receiptNumber: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.goodsReceipt.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'goodsReceipt', { receiptDate: 'desc' }),
        ...pageParams(pagination),
        include: GOODS_RECEIPT_LIST_INCLUDE,
      }),
      this.prisma.goodsReceipt.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const receipt = await this.prisma.goodsReceipt.findFirst({
      where: { id, companyId },
      include: GOODS_RECEIPT_DETAIL_INCLUDE,
    });
    if (!receipt) {
      throw new AppException('NOT_FOUND', 'Goods receipt not found', 404);
    }
    return receipt;
  }

  async post(id: string, companyId: string, userId: string, idempotencyKey?: string) {
    const { receipt, journalNumber } = await this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        await this.idempotency.ensure(tx, companyId, idempotencyKey, `POST /goods-receipts/${id}/post`, idempotencyKey);
      }

      const receipt = await tx.goodsReceipt.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!receipt) {
        throw new AppException('NOT_FOUND', 'Goods receipt not found', 404);
      }
      assertTransition('goods_receipt', receipt.status, 'posted');

      const inventoryAccountId = await this.accountingSettings.requireAccount(companyId, 'inventoryAccountId', tx);
      const grIrAccountId = await this.accountingSettings.requireAccount(companyId, 'grIrAccountId', tx);

      let totalCost = toDecimal(0);
      for (const item of receipt.items) {
        totalCost = totalCost.plus(toDecimal(item.quantity).mul(toDecimal(item.unitCost)));
      }

      await this.stock.applyMovements(
        tx,
        receipt.items.map((item) => ({
          companyId,
          warehouseId: receipt.warehouseId,
          variantId: item.variantId,
          batchId: item.batchId,
          serialId: item.serialId,
          transactionType: 'purchase' as const,
          quantity: item.quantity.toString(),
          unitCost: item.unitCost.toString(),
          referenceType: 'goods_receipt',
          referenceId: receipt.id,
          createdBy: userId,
        })),
      );

      const journal = await this.journalService.postJournal(tx, {
        companyId,
        date: receipt.receiptDate,
        description: `Goods receipt ${receipt.receiptNumber}`,
        referenceType: 'goods_receipt',
        referenceId: receipt.id,
        createdBy: userId,
        lines: [
          { accountId: inventoryAccountId, debit: totalCost.toString() },
          { accountId: grIrAccountId, credit: totalCost.toString() },
        ],
      });

      const posted = await tx.goodsReceipt.update({
        where: { id: receipt.id },
        data: { status: 'posted' },
        include: GOODS_RECEIPT_DETAIL_INCLUDE,
      });

      if (receipt.purchaseOrderId) {
        await this.advancePurchaseOrderStatus(tx, receipt.purchaseOrderId, companyId);
      }

      if (idempotencyKey) {
        await this.idempotency.record(tx, companyId, idempotencyKey, `POST /goods-receipts/${id}/post`, idempotencyKey);
      }
      return { receipt: posted, journalNumber: journal.journalNumber };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'goods_receipts',
      recordId: id,
      action: 'update',
      newData: { status: 'posted', journalNumber },
    });
    return receipt;
  }

  async cancel(id: string, companyId: string, userId: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      const receipt = await tx.goodsReceipt.findFirst({ where: { id, companyId } });
      if (!receipt) {
        throw new AppException('NOT_FOUND', 'Goods receipt not found', 404);
      }
      assertTransition('goods_receipt', receipt.status, 'cancelled');
      const updated = await tx.goodsReceipt.update({
        where: { id },
        data: { status: 'cancelled' },
        include: GOODS_RECEIPT_DETAIL_INCLUDE,
      });
      return { result: updated, previousStatus: receipt.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'goods_receipts',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: 'cancelled' },
    });
    return result;
  }

  private async advancePurchaseOrderStatus(tx: Tx, purchaseOrderId: string, companyId: string) {
    const order = await tx.purchaseOrder.findFirst({
      where: { id: purchaseOrderId, companyId },
      include: { items: true },
    });
    if (!order || (order.status !== 'approved' && order.status !== 'partially_received')) {
      return;
    }

    const receivedItems = await tx.goodsReceiptItem.findMany({
      where: { receipt: { purchaseOrderId: order.id, companyId, status: 'posted' } },
      select: { variantId: true, quantity: true },
    });
    const receivedByVariant = new Map<string, ReturnType<typeof toDecimal>>();
    for (const item of receivedItems) {
      receivedByVariant.set(
        item.variantId,
        (receivedByVariant.get(item.variantId) ?? toDecimal(0)).plus(item.quantity),
      );
    }

    const fullyReceived = order.items.every((line) =>
      (receivedByVariant.get(line.variantId) ?? toDecimal(0)).gte(line.quantity),
    );

    if (fullyReceived) {
      if (order.status === 'approved') {
        assertTransition('purchase_order', order.status, 'partially_received');
        await tx.purchaseOrder.update({ where: { id: order.id }, data: { status: 'partially_received' } });
      }
      assertTransition('purchase_order', 'partially_received', 'received');
      await tx.purchaseOrder.update({ where: { id: order.id }, data: { status: 'received' } });
    } else if (order.status === 'approved') {
      assertTransition('purchase_order', order.status, 'partially_received');
      await tx.purchaseOrder.update({ where: { id: order.id }, data: { status: 'partially_received' } });
    }
  }
}
