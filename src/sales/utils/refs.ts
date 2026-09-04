import { Tax } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { Tx } from '../../prisma/tx';

export interface SalesRefsInput {
  customerId: string;
  branchId?: string | null;
  variantIds: string[];
  taxIds: (string | null | undefined)[];
}

export async function resolveSalesRefs(
  tx: Tx,
  companyId: string,
  input: SalesRefsInput,
): Promise<Map<string, Tax>> {
  const customer = await tx.customer.findFirst({
    where: { id: input.customerId, companyId, status: 'active' },
  });
  if (!customer) {
    throw new AppException('INVALID_REFERENCE', 'Customer does not belong to the active company', 400);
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
