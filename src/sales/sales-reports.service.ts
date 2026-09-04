import { Injectable } from '@nestjs/common';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';

export interface ReceivableRow {
  customerId: string;
  customerCode: string;
  customerName: string;
  outstanding: string;
}

@Injectable()
export class SalesReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async receivables(companyId: string): Promise<ReceivableRow[]> {
    const grouped = await this.prisma.salesInvoice.groupBy({
      by: ['customerId'],
      where: { companyId, status: { in: ['posted', 'partially_paid'] } },
      _sum: { totalAmount: true, paidAmount: true },
    });
    const rows = grouped
      .map((group) => ({
        customerId: group.customerId,
        outstanding: (group._sum.totalAmount ?? toDecimal(0)).minus(group._sum.paidAmount ?? toDecimal(0)),
      }))
      .filter((row) => row.outstanding.gt(0))
      .sort((a, b) => (a.outstanding.lt(b.outstanding) ? 1 : a.outstanding.gt(b.outstanding) ? -1 : 0));
    if (rows.length === 0) {
      return [];
    }

    const customers = await this.prisma.customer.findMany({
      where: { companyId, id: { in: rows.map((row) => row.customerId) } },
      select: { id: true, code: true, name: true },
    });
    const customerMap = new Map(customers.map((customer) => [customer.id, customer]));

    return rows.map((row) => ({
      customerId: row.customerId,
      customerCode: customerMap.get(row.customerId)?.code ?? '',
      customerName: customerMap.get(row.customerId)?.name ?? '',
      outstanding: row.outstanding.toString(),
    }));
  }
}
