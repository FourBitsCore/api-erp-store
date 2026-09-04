import { Prisma, Tax } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { calculateTotals, lineNetAmount } from '../utils/totals';

function makeTax(id: string, rate: string, isInclusive: boolean): Tax {
  return {
    id,
    companyId: 'company',
    code: 'TAX',
    name: 'Tax',
    rate: new Prisma.Decimal(rate),
    isInclusive,
    status: 'active',
  } as unknown as Tax;
}

describe('calculateTotals', () => {
  const exclusiveTax = makeTax('t1', '11', false);
  const inclusiveTax = makeTax('t2', '11', true);

  it('computes totals without tax', () => {
    const result = calculateTotals(
      [
        { quantity: '2', unitPrice: '5000', discountAmount: '500' },
        { quantity: '1', unitPrice: '10000' },
      ],
      new Map(),
    );
    expect(result.subtotal.toString()).toBe('19500');
    expect(result.taxAmount.toString()).toBe('0');
    expect(result.discountAmount.toString()).toBe('500');
    expect(result.totalAmount.toString()).toBe('19500');
    expect(result.revenueNet.toString()).toBe('19500');
  });

  it('computes exclusive tax on top of net', () => {
    const result = calculateTotals(
      [{ quantity: '1', unitPrice: '100000', taxId: 't1' }],
      new Map([['t1', exclusiveTax]]),
    );
    expect(result.subtotal.toString()).toBe('100000');
    expect(result.taxAmount.toString()).toBe('11000');
    expect(result.totalAmount.toString()).toBe('111000');
  });

  it('extracts tax from inclusive price', () => {
    const result = calculateTotals(
      [{ quantity: '1', unitPrice: '111000', taxId: 't2' }],
      new Map([['t2', inclusiveTax]]),
    );
    expect(result.subtotal.toString()).toBe('111000');
    expect(result.totalAmount.toString()).toBe('111000');
    expect(result.revenueNet.lt(result.subtotal)).toBe(true);
    expect(result.taxAmount.gt(0)).toBe(true);
    const expectedTax = result.subtotal.minus(result.subtotal.div(new Prisma.Decimal('1.11')));
    expect(result.taxAmount.toFixed(2)).toBe(expectedTax.toFixed(2));
  });

  it('rejects discount greater than gross', () => {
    expect(() => lineNetAmount({ quantity: '1', unitPrice: '1000', discountAmount: '2000' })).toThrow(AppException);
  });

  it('rejects unknown tax reference', () => {
    expect(() => calculateTotals([{ quantity: '1', unitPrice: '100', taxId: 'missing' }], new Map())).toThrow(
      AppException,
    );
  });
});
