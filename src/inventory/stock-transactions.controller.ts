import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from './stock.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';

@Controller('stock-transactions')
export class StockTransactionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
  ) {}

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('warehouseId') warehouseId?: string,
    @Query('variantId') variantId?: string,
    @Query('type') type?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const where = {
      companyId: ctx.companyId,
      ...(warehouseId ? { warehouseId } : {}),
      ...(variantId ? { variantId } : {}),
      ...(type ? { transactionType: type } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockTransaction.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'stockTransaction', { createdAt: 'desc' }),
        ...pageParams(pagination),
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          variant: {
            select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } },
          },
        },
      }),
      this.prisma.stockTransaction.count({ where }),
    ]);

    const data = items.map((item) => ({
      ...item,
      quantity: item.quantity.toString(),
      unitCost: item.unitCost.toString(),
    }));

    return toPage(data, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  @Post('adjustments')
  @RequirePermissions('stock_adjustments:create')
  async adjust(@Body() dto: CreateStockAdjustmentDto, @AuthContext() ctx: AuthContext) {
    return this.prisma.$transaction(async (tx) => {
      const result = await this.stockService.applyMovement(tx, {
        companyId: ctx.companyId,
        warehouseId: dto.warehouseId,
        variantId: dto.variantId,
        batchId: dto.batchId ?? null,
        serialId: dto.serialId ?? null,
        transactionType: 'adjustment',
        quantity: dto.quantity,
        signedQuantity: dto.quantity,
        unitCost: dto.unitCost,
        notes: dto.notes,
        createdBy: ctx.userId,
      });
      if (!result) {
        throw new AppException('ADJUSTMENT_FAILED', 'Stock adjustment failed', 500);
      }
      return result;
    });
  }
}
