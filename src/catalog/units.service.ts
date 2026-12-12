import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { ListUnitsDto } from './dto/list-units.dto';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';

@Injectable()
export class UnitsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUnitDto) {
    const existing = await this.prisma.unit.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new AppException('DUPLICATE', 'Unit with this code already exists', 409, {
        code: dto.code,
      });
    }

    return this.prisma.unit.create({
      data: {
        code: dto.code,
        name: dto.name,
        decimalPlaces: dto.decimalPlaces ?? 0,
      },
    });
  }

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

  async update(id: string, dto: UpdateUnitDto) {
    await this.findOne(id);

    if (dto.code) {
      const existing = await this.prisma.unit.findUnique({
        where: { code: dto.code },
      });
      if (existing && existing.id !== id) {
        throw new AppException('DUPLICATE', 'Unit with this code already exists', 409, {
          code: dto.code,
        });
      }
    }

    return this.prisma.unit.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        decimalPlaces: dto.decimalPlaces,
      },
    });
  }

  async delete(id: string) {
    await this.findOne(id);

    const [productCount, variantCount] = await this.prisma.$transaction([
      this.prisma.product.count({ where: { baseUnitId: id } }),
      this.prisma.productVariant.count({ where: { unitId: id } }),
    ]);

    if (productCount > 0 || variantCount > 0) {
      throw new AppException(
        'UNIT_IN_USE',
        'Cannot delete unit because it is referenced by products or variants',
        400,
        { productCount, variantCount },
      );
    }

    await this.prisma.unit.delete({
      where: { id },
    });

    return { id, deleted: true };
  }
}
