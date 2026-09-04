import { Controller, Get, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';

@Controller('stock-balances')
export class StockBalancesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('warehouseId') warehouseId?: string,
    @Query('variantId') variantId?: string,
    @Query('search') search?: string,
  ) {
    const where = {
      warehouse: { companyId: ctx.companyId },
      ...(warehouseId ? { warehouseId } : {}),
      ...(variantId ? { variantId } : {}),
      ...(search
        ? {
            OR: [
              { variant: { sku: { contains: search, mode: 'insensitive' as const } } },
              { variant: { product: { name: { contains: search, mode: 'insensitive' as const } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockBalance.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'stockBalance', { quantity: 'desc' }),
        ...pageParams(pagination),
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          location: { select: { id: true, code: true, name: true } },
          variant: {
            select: {
              id: true,
              sku: true,
              variantName: true,
              product: { select: { id: true, code: true, name: true } },
              unit: { select: { code: true } },
            },
          },
        },
      }),
      this.prisma.stockBalance.count({ where }),
    ]);

    const data = items.map((item) => ({
      ...item,
      quantity: item.quantity.toString(),
      reservedQuantity: item.reservedQuantity.toString(),
      availableQuantity: item.quantity.minus(item.reservedQuantity).toString(),
    }));

    return toPage(data, new PageMetaDto(pagination.page, pagination.limit, total));
  }
}
