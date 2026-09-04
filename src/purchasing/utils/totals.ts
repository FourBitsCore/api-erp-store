import { Tax } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { Decimal, toDecimal } from '../../common/validators/money';

export interface PurchaseTotalsItemInput {
  quantity: string | number | Decimal;
  unitPrice: string | number | Decimal;
  discountAmount?: string | number | Decimal | null;
  taxId?: string | null;
}

export interface PurchaseTotalsResult {
  subtotal: Decimal;
  taxAmount: Decimal;
  discountAmount: Decimal;
  totalAmount: Decimal;
  expenseNet: Decimal;
}

export function lineNetAmount(item: PurchaseTotalsItemInput): Decimal {
  const net = toDecimal(item.quantity).mul(toDecimal(item.unitPrice)).minus(
    item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0),
  );
  if (net.lt(0)) {
    throw new AppException('INVALID_LINE_AMOUNT', 'Line discount cannot exceed quantity times unit price', 422);
  }
  return net;
}

export function calculateTotals(items: PurchaseTotalsItemInput[], taxes: Map<string, Tax>): PurchaseTotalsResult {
  let subtotal = toDecimal(0);
  let taxAmount = toDecimal(0);
  let discountAmount = toDecimal(0);
  let expenseNet = toDecimal(0);
  let totalAmount = toDecimal(0);

  for (const item of items) {
    const net = lineNetAmount(item);
    const discount = item.discountAmount != null ? toDecimal(item.discountAmount) : toDecimal(0);
    let taxPortion = toDecimal(0);
    let netForExpense = net;
    let exclusiveTax = toDecimal(0);
    if (item.taxId) {
      const tax = taxes.get(item.taxId);
      if (!tax) {
        throw new AppException('INVALID_REFERENCE', 'Tax does not belong to this company', 400);
      }
      const rate = toDecimal(tax.rate);
      if (tax.isInclusive) {
        taxPortion = net.minus(net.div(toDecimal(1).plus(rate.div(100))));
        netForExpense = net.minus(taxPortion);
      } else {
        taxPortion = net.mul(rate.div(100));
        netForExpense = net;
        exclusiveTax = taxPortion;
      }
    }
    subtotal = subtotal.plus(net);
    taxAmount = taxAmount.plus(taxPortion);
    discountAmount = discountAmount.plus(discount);
    expenseNet = expenseNet.plus(netForExpense);
    totalAmount = totalAmount.plus(net).plus(exclusiveTax);
  }

  return {
    subtotal,
    taxAmount,
    discountAmount,
    totalAmount,
    expenseNet,
  };
}
