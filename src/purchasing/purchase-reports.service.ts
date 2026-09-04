import { Injectable } from '@nestjs/common';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';

export interface PayablesRow {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  outstanding: string;
}

@Injectable()
export class PurchaseReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async payables(companyId: string): Promise<PayablesRow[]> {
    const grouped = await this.prisma.purchaseInvoice.groupBy({
      by: ['supplierId'],
      where: { companyId, status: { in: ['posted', 'partially_paid'] } },
      _sum: { totalAmount: true, paidAmount: true },
    });

    const outstandingBySupplier = new Map<string, ReturnType<typeof toDecimal>>();
    for (const group of grouped) {
      const total = group._sum.totalAmount ?? toDecimal(0);
      const paid = group._sum.paidAmount ?? toDecimal(0);
      const outstanding = total.minus(paid);
      if (outstanding.gt(0)) {
        outstandingBySupplier.set(group.supplierId, outstanding);
      }
    }

    if (outstandingBySupplier.size === 0) {
      return [];
    }

    const suppliers = await this.prisma.supplier.findMany({
      where: { companyId, id: { in: [...outstandingBySupplier.keys()] } },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });

    return suppliers.map((supplier) => ({
      supplierId: supplier.id,
      supplierCode: supplier.code,
      supplierName: supplier.name,
      outstanding: outstandingBySupplier.get(supplier.id)!.toString(),
    }));
  }
}
