import { Injectable } from '@nestjs/common';
import { Tx } from '../prisma/tx';
import { AppException } from '../common/exceptions/app.exception';
import { toDecimal } from '../common/validators/money';

export type StockTransactionType =
  | 'purchase'
  | 'sale'
  | 'transfer_in'
  | 'transfer_out'
  | 'adjustment'
  | 'production_in'
  | 'production_out'
  | 'return_in'
  | 'return_out';

const SIGN_MAP: Record<StockTransactionType, 1 | -1 | 0> = {
  purchase: 1,
  sale: -1,
  transfer_in: 1,
  transfer_out: -1,
  adjustment: 0,
  production_in: 1,
  production_out: -1,
  return_in: 1,
  return_out: -1,
};

export interface StockMovementInput {
  companyId: string;
  warehouseId: string;
  locationId?: string | null;
  variantId: string;
  batchId?: string | null;
  serialId?: string | null;
  transactionType: StockTransactionType;
  quantity: string | number;
  signedQuantity?: string | number;
  unitCost?: string | number;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  createdBy?: string;
}

export interface MovementResult {
  balanceQuantity: string;
}

@Injectable()
export class StockService {
  async applyMovement(tx: Tx, input: StockMovementInput): Promise<MovementResult> {
    const warehouse = await tx.warehouse.findFirst({
      where: { id: input.warehouseId, companyId: input.companyId, status: 'active' },
    });
    if (!warehouse) {
      throw new AppException('INVALID_REFERENCE', 'Warehouse does not belong to the active company', 400);
    }

    const variant = await tx.productVariant.findFirst({
      where: { id: input.variantId, companyId: input.companyId, status: 'active' },
      include: { product: true },
    });
    if (!variant) {
      throw new AppException('INVALID_REFERENCE', 'Product variant does not belong to the active company', 400);
    }

    let locationId = input.locationId ?? null;
    if (locationId) {
      const location = await tx.warehouseLocation.findFirst({
        where: { id: locationId, warehouseId: warehouse.id },
      });
      if (!location) {
        throw new AppException('INVALID_REFERENCE', 'Location does not belong to this warehouse', 400);
      }
    } else {
      const main = await tx.warehouseLocation.findFirst({
        where: { warehouseId: warehouse.id, code: 'MAIN' },
      });
      locationId = main?.id ?? null;
    }

    let batchId = input.batchId ?? null;
    if (batchId) {
      const batch = await tx.inventoryBatch.findFirst({
        where: { id: batchId, companyId: input.companyId, variantId: variant.id },
      });
      if (!batch) {
        throw new AppException('INVALID_REFERENCE', 'Batch does not belong to this variant in this company', 400);
      }
    } else if (variant.product.trackBatch) {
      throw new AppException('BATCH_REQUIRED', 'This product requires a batch reference for stock movements', 422);
    }

    if (variant.product.trackSerial && !input.serialId) {
      throw new AppException('SERIAL_REQUIRED', 'This product requires a serial reference for stock movements', 422);
    }

    const sign = SIGN_MAP[input.transactionType];
    let delta: ReturnType<typeof toDecimal>;
    if (sign === 0) {
      delta = toDecimal(input.signedQuantity ?? input.quantity);
      if (delta.isZero()) {
        throw new AppException('INVALID_QUANTITY', 'Adjustment quantity must not be zero', 422);
      }
    } else {
      const magnitude = toDecimal(input.quantity);
      if (magnitude.lte(0)) {
        throw new AppException('INVALID_QUANTITY', 'Quantity must be greater than zero', 422);
      }
      delta = magnitude.mul(sign);
    }

    const lockKey = [warehouse.id, locationId ?? '-', variant.id, batchId ?? '-'].join(':');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const balance = await tx.stockBalance.findFirst({
      where: { warehouseId: warehouse.id, locationId, variantId: variant.id, batchId },
    });
    const currentQuantity = balance?.quantity ?? toDecimal(0);
    const newQuantity = currentQuantity.plus(delta);
    if (newQuantity.lt(0)) {
      throw new AppException(
        'INSUFFICIENT_STOCK',
        'Stock movement would result in negative stock',
        422,
        {
          variantId: variant.id,
          sku: variant.sku,
          warehouseId: warehouse.id,
          available: currentQuantity.toString(),
          requestedChange: delta.toString(),
        },
      );
    }

    if (balance) {
      await tx.stockBalance.update({
        where: { id: balance.id },
        data: { quantity: newQuantity },
      });
    } else {
      await tx.stockBalance.create({
        data: {
          warehouseId: warehouse.id,
          locationId,
          variantId: variant.id,
          batchId,
          quantity: newQuantity,
        },
      });
    }

    if (input.serialId) {
      if (input.transactionType === 'sale' || input.transactionType === 'transfer_out' || input.transactionType === 'production_out') {
        await tx.inventorySerial.updateMany({
          where: { id: input.serialId, companyId: input.companyId },
          data: { status: 'sold' },
        });
      } else if (input.transactionType === 'purchase' || input.transactionType === 'return_in') {
        await tx.inventorySerial.updateMany({
          where: { id: input.serialId, companyId: input.companyId },
          data: { status: 'available' },
        });
      }
    }

    await tx.stockTransaction.create({
      data: {
        companyId: input.companyId,
        warehouseId: warehouse.id,
        variantId: variant.id,
        batchId,
        serialId: input.serialId ?? null,
        transactionType: input.transactionType,
        quantity: delta,
        unitCost: input.unitCost !== undefined ? toDecimal(input.unitCost) : toDecimal(0),
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        notes: input.notes,
        createdBy: input.createdBy,
      },
    });

    return { balanceQuantity: newQuantity.toString() };
  }

  async applyMovements(tx: Tx, inputs: StockMovementInput[]): Promise<void> {
    for (const input of inputs) {
      await this.applyMovement(tx, input);
    }
  }

  async getMainLocationId(tx: Tx, warehouseId: string): Promise<string | null> {
    const main = await tx.warehouseLocation.findFirst({
      where: { warehouseId, code: 'MAIN' },
    });
    return main?.id ?? null;
  }
}
