import { AppException } from '../exceptions/app.exception';

export const STATE_MAPS: Record<string, Record<string, string[]>> = {
  quotation: {
    draft: ['sent', 'cancelled'],
    sent: ['accepted', 'rejected', 'cancelled'],
    accepted: [],
    rejected: [],
    expired: [],
    cancelled: [],
  },
  sales_order: {
    draft: ['confirmed', 'cancelled'],
    confirmed: ['processing', 'cancelled'],
    processing: ['completed'],
    completed: [],
    cancelled: [],
  },
  delivery: {
    draft: ['packed', 'cancelled'],
    packed: ['shipped', 'cancelled'],
    shipped: ['completed'],
    completed: [],
    cancelled: [],
  },
  sales_invoice: {
    draft: ['posted', 'void'],
    posted: ['partially_paid', 'paid', 'void'],
    partially_paid: ['paid', 'void'],
    paid: [],
    void: [],
  },
  payment: {
    draft: ['posted', 'void'],
    posted: ['void'],
    void: [],
  },
  purchase_request: {
    draft: ['submitted', 'cancelled'],
    submitted: ['approved', 'rejected', 'cancelled'],
    approved: [],
    rejected: [],
    cancelled: [],
  },
  purchase_order: {
    draft: ['submitted', 'cancelled'],
    submitted: ['approved', 'cancelled'],
    approved: ['partially_received', 'cancelled'],
    partially_received: ['received'],
    received: [],
    cancelled: [],
  },
  goods_receipt: {
    draft: ['posted', 'cancelled'],
    posted: [],
    cancelled: [],
  },
  purchase_invoice: {
    draft: ['posted', 'void'],
    posted: ['partially_paid', 'paid', 'void'],
    partially_paid: ['paid', 'void'],
    paid: [],
    void: [],
  },
  stock_transfer: {
    draft: ['approved', 'cancelled'],
    approved: ['in_transit', 'cancelled'],
    in_transit: ['completed'],
    completed: [],
    cancelled: [],
  },
  stock_opname: {
    draft: ['counted', 'cancelled'],
    counted: ['approved', 'cancelled'],
    approved: [],
    cancelled: [],
  },
  journal_entry: {
    draft: ['posted', 'void'],
    posted: ['void'],
    void: [],
  },
  production_order: {
    draft: ['planned', 'cancelled'],
    planned: ['in_progress', 'cancelled'],
    in_progress: ['completed'],
    completed: [],
    cancelled: [],
  },
  expense: {
    draft: ['posted', 'void'],
    posted: ['void'],
    void: [],
  },
};

export type DocumentType = keyof typeof STATE_MAPS | string;

export function assertTransition(docType: DocumentType, from: string, to: string): void {
  const map = STATE_MAPS[docType];
  if (!map) {
    throw new AppException('UNKNOWN_DOCUMENT_TYPE', `Unknown document type: ${docType}`, 500);
  }
  const allowed = map[from];
  if (!allowed || !allowed.includes(to)) {
    throw new AppException(
      'INVALID_STATE',
      `Invalid status transition for ${docType}: ${from} -> ${to}`,
      422,
      { documentType: docType, from, allowedTransitions: allowed ?? [] },
    );
  }
}

export function canTransition(docType: DocumentType, from: string, to: string): boolean {
  const map = STATE_MAPS[docType];
  if (!map) return false;
  const allowed = map[from];
  return Boolean(allowed && allowed.includes(to));
}
