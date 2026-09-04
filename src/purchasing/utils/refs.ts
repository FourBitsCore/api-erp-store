import { Tax } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { Tx } from '../../prisma/tx';

export interface PurchaseRefsInput {
  supplierId: string;
  branchId?: string | null;
  variantIds: string[];
  taxIds: (string | null | undefined)[];
}

export async function resolvePurchaseRefs(
  tx: Tx,
  companyId: string,
  input: PurchaseRefsInput,
): Promise<Map<string, Tax>> {
  const supplier = await tx.supplier.findFirst({
    where: { id: input.supplierId, companyId, status: 'active' },
  });
  if (!supplier) {
    throw new AppException('INVALID_REFERENCE', 'Supplier does not belong to the active company', 400);
  }

  if (input.branchId) {
    const branch = await tx.branch.findFirst({ where: { id: input.branchId, companyId } });
    if (!branch) {
      throw new AppException('INVALID_REFERENCE', 'Branch does not belong to this company', 400);
    }
  }

  const variantIds = [...new Set(input.variantIds)];
  if (variantIds.length > 0) {
    const variants = await tx.productVariant.findMany({
      where: { companyId, status: 'active', id: { in: variantIds } },
    });
    if (variants.length !== variantIds.length) {
      throw new AppException('INVALID_REFERENCE', 'One or more variants do not belong to the active company', 400);
    }
  }

  const taxIds = [...new Set(input.taxIds.filter((id): id is string => Boolean(id)))];
  const taxes = await tx.tax.findMany({ where: { companyId, id: { in: taxIds } } });
  return new Map(taxes.map((tax) => [tax.id, tax]));
}

export async function resolveActiveVariants(tx: Tx, companyId: string, variantIds: string[]): Promise<void> {
  const uniqueIds = [...new Set(variantIds)];
  if (uniqueIds.length === 0) {
    return;
  }
  const variants = await tx.productVariant.findMany({
    where: { companyId, status: 'active', id: { in: uniqueIds } },
  });
  if (variants.length !== uniqueIds.length) {
    throw new AppException('INVALID_REFERENCE', 'One or more variants do not belong to the active company', 400);
  }
}

export async function resolveTaxMap(tx: Tx, companyId: string, taxIds: (string | null | undefined)[]): Promise<Map<string, Tax>> {
  const uniqueIds = [...new Set(taxIds.filter((id): id is string => Boolean(id)))];
  const taxes = await tx.tax.findMany({ where: { companyId, id: { in: uniqueIds } } });
  return new Map(taxes.map((tax) => [tax.id, tax]));
}
