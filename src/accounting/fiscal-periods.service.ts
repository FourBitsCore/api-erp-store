import { Injectable } from '@nestjs/common';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFiscalPeriodDto } from './dto/create-fiscal-period.dto';

@Injectable()
export class FiscalPeriodsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(companyId: string, dto: CreateFiscalPeriodDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate < startDate) {
      throw new AppException('INVALID_PERIOD', 'End date must be on or after start date', 422);
    }
    const overlap = await this.prisma.fiscalPeriod.findFirst({
      where: {
        companyId,
        OR: [{ startDate: { lte: endDate }, endDate: { gte: startDate } }],
      },
    });
    if (overlap) {
      throw new AppException('PERIOD_OVERLAP', 'Fiscal period overlaps an existing period', 409, {
        existingPeriod: overlap.name,
      });
    }
    return this.prisma.fiscalPeriod.create({
      data: { companyId, name: dto.name, startDate, endDate, status: 'open' },
    });
  }

  async list(companyId: string) {
    return this.prisma.fiscalPeriod.findMany({
      where: { companyId },
      orderBy: { startDate: 'desc' },
    });
  }

  private async findOne(id: string, companyId: string) {
    const period = await this.prisma.fiscalPeriod.findFirst({ where: { id, companyId } });
    if (!period) {
      throw new AppException('NOT_FOUND', 'Fiscal period not found', 404);
    }
    return period;
  }

  async close(id: string, companyId: string) {
    await this.findOne(id, companyId);
    return this.prisma.fiscalPeriod.update({ where: { id }, data: { status: 'closed' } });
  }

  async open(id: string, companyId: string) {
    await this.findOne(id, companyId);
    return this.prisma.fiscalPeriod.update({ where: { id }, data: { status: 'open' } });
  }
}
