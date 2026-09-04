import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class PaginationDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9_.]+:(asc|desc)$/)
  sort?: string;
}

export class PageMetaDto {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;

  constructor(page: number, limit: number, total: number) {
    this.page = page;
    this.limit = limit;
    this.total = total;
    this.totalPages = Math.ceil(total / limit);
  }
}

export type Paginated<T> = { data: T[]; meta: PageMetaDto };

export function toPage<T>(data: T[], meta: PageMetaDto): Paginated<T> {
  return { data, meta };
}

export function pageParams(dto: PaginationDto): { skip: number; take: number } {
  return { skip: (dto.page - 1) * dto.limit, take: dto.limit };
}

const ALLOWED_SORT_FIELDS: Record<string, string[]> = {
  delivery: ['deliveryNumber', 'deliveryDate', 'status', 'createdBy', 'companyId', 'salesOrderId', 'warehouseId'],
  salesOrder: ['orderNumber', 'orderDate', 'status', 'totalAmount', 'createdBy', 'companyId'],
  salesInvoice: ['invoiceNumber', 'invoiceDate', 'dueDate', 'status', 'totalAmount', 'createdBy', 'companyId'],
  quotation: ['quotationNumber', 'quotationDate', 'validUntil', 'status', 'totalAmount', 'createdBy', 'companyId'],
  purchaseOrder: ['orderNumber', 'orderDate', 'status', 'totalAmount', 'createdBy', 'companyId'],
  purchaseInvoice: ['invoiceNumber', 'invoiceDate', 'dueDate', 'status', 'totalAmount', 'createdBy', 'companyId'],
  goodsReceipt: ['receiptNumber', 'receiptDate', 'status', 'createdBy', 'companyId'],
  purchaseRequest: ['requestNumber', 'requestDate', 'status', 'createdBy', 'companyId'],
  journalEntry: ['journalNumber', 'journalDate', 'status', 'createdBy', 'companyId'],
  stockTransfer: ['transferNumber', 'transferDate', 'status', 'createdBy', 'companyId'],
  stockOpname: ['opnameNumber', 'opnameDate', 'status', 'createdBy', 'companyId'],
  expense: ['expenseNumber', 'expenseDate', 'status', 'amount', 'createdBy', 'companyId'],
  approvalRequest: ['documentType', 'documentId', 'status', 'requestedAt', 'companyId'],
  workCenter: ['code', 'name', 'status', 'companyId'],
  billOfMaterial: ['version', 'outputQuantity', 'isActive', 'companyId'],
  productionOrder: ['orderNumber', 'plannedDate', 'status', 'quantity', 'companyId'],
  customerPayment: ['paymentNumber', 'paymentDate', 'amount', 'status', 'companyId'],
  supplierPayment: ['paymentNumber', 'paymentDate', 'amount', 'status', 'companyId'],
  chartOfAccount: ['accountCode', 'accountName', 'accountType', 'companyId'],
  fiscalPeriod: ['name', 'startDate', 'endDate', 'status', 'companyId'],
  cashAccount: ['code', 'name', 'accountType', 'companyId'],
  user: ['username', 'email', 'fullName', 'status'],
  customer: ['code', 'name', 'status', 'companyId'],
  supplier: ['code', 'name', 'status', 'companyId'],
  product: ['code', 'name', 'productType', 'status', 'companyId'],
  productVariant: ['sku', 'barcode', 'variantName', 'status', 'companyId'],
  tax: ['code', 'name', 'rate', 'status', 'companyId'],
  priceList: ['code', 'name', 'companyId'],
  stockBalance: ['quantity', 'reservedQuantity', 'variantId', 'warehouseId'],
  stockTransaction: ['transactionType', 'quantity', 'createdAt', 'companyId'],
  unit: ['code', 'name', 'decimalPlaces'],
  productType: ['code', 'name', 'isStockable', 'isService', 'hasVariants', 'hasBom', 'status', 'createdAt'],
  productCategory: ['code', 'name', 'status', 'companyId'],
  brand: ['name', 'companyId'],
};

export function buildOrderBy(sort?: string): Record<string, 'asc' | 'desc'> | undefined {
  if (!sort) return undefined;
  const [path, direction] = sort.split(':') as [string, 'asc' | 'desc'];
  const parts = path.split('.');
  const orderBy: Record<string, unknown> = {};
  let node = orderBy;
  for (let i = 0; i < parts.length; i++) {
    if (i === parts.length - 1) {
      node[parts[i]] = direction;
    } else {
      node[parts[i]] = {};
      node = node[parts[i]] as Record<string, unknown>;
    }
  }
  return orderBy as Record<string, 'asc' | 'desc'>;
}

export function buildSafeOrderBy(
  sort: string | undefined,
  model: string,
  fallback: Record<string, 'asc' | 'desc'>,
): Record<string, 'asc' | 'desc'> {
  if (!sort) return fallback;
  const field = sort.split(':')[0].split('.').pop()!;
  const allowed = ALLOWED_SORT_FIELDS[model];
  if (allowed && !allowed.includes(field)) {
    return fallback;
  }
  return buildOrderBy(sort) ?? fallback;
}
