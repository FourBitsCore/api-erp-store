import { AppException } from '../exceptions/app.exception';
import { STATE_MAPS, assertTransition, canTransition } from '../state-machine/state-machine';

describe('state machine', () => {
  it('allows valid sales order transitions', () => {
    expect(() => assertTransition('sales_order', 'draft', 'confirmed')).not.toThrow();
    expect(() => assertTransition('sales_order', 'confirmed', 'processing')).not.toThrow();
    expect(() => assertTransition('sales_order', 'processing', 'completed')).not.toThrow();
  });

  it('rejects invalid sales order transitions', () => {
    expect(() => assertTransition('sales_order', 'draft', 'completed')).toThrow(AppException);
    expect(() => assertTransition('sales_order', 'completed', 'cancelled')).toThrow(AppException);
    expect(() => assertTransition('sales_order', 'cancelled', 'draft')).toThrow(AppException);
  });

  it('rejects cancelled documents from completing', () => {
    expect(() => assertTransition('quotation', 'cancelled', 'accepted')).toThrow(AppException);
    expect(() => assertTransition('purchase_order', 'cancelled', 'received')).toThrow(AppException);
  });

  it('allows reversal-style void of posted invoices and journals', () => {
    expect(() => assertTransition('sales_invoice', 'posted', 'void')).not.toThrow();
    expect(() => assertTransition('journal_entry', 'posted', 'void')).not.toThrow();
  });

  it('reports canTransition without throwing', () => {
    expect(canTransition('stock_transfer', 'approved', 'in_transit')).toBe(true);
    expect(canTransition('stock_transfer', 'draft', 'completed')).toBe(false);
    expect(canTransition('unknown_doc', 'a', 'b')).toBe(false);
  });

  it('covers every document family with terminal states', () => {
    const maps = Object.entries(STATE_MAPS) as Array<[string, Record<string, string[]>]>;
    for (const [docType, map] of maps) {
      const states = Object.keys(map);
      expect(states.length).toBeGreaterThan(0);
      expect(states.some((from) => map[from].length === 0)).toBe(true);
      void docType;
    }
  });
});
