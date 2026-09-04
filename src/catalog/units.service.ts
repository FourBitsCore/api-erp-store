import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { ListUnitsDto } from './dto/list-units.dto';

@Injectable()
export class UnitsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(dto: ListUnitsDto) {
    const where: Prisma.UnitWhereInput = dto.search
      ? {
          OR: [
            { code: { contains: dto.search, mode: 'insensitive' } },
            { name: { contains: dto.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [data, total] = await this.prisma.$transaction([
      this.prisma.unit.findMany({
        where,
        orderBy: buildSafeOrderBy(dto.sort, 'unit', { code: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.unit.count({ where }),
    ]);

    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string) {
    const unit = await this.prisma.unit.findUnique({
      where: { id },
    });
    if (!unit) {
      throw new AppException('NOT_FOUND', 'Unit not found', 404);
    }
    return unit;
  }
}
