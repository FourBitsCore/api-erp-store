import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateGoodsReceiptDto } from './dto/create-goods-receipt.dto';
import { GoodsReceiptsService } from './goods-receipts.service';

@Controller('goods-receipts')
export class GoodsReceiptsController {
  constructor(private readonly goodsReceiptsService: GoodsReceiptsService) {}

  @Post()
  @RequirePermissions('goods_receipts:create')
  async create(@Body() dto: CreateGoodsReceiptDto, @AuthContext() ctx: AuthContext) {
    return this.goodsReceiptsService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.goodsReceiptsService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.goodsReceiptsService.findOne(id, ctx.companyId);
  }

  @Post(':id/post')
  @RequirePermissions('goods_receipts:post')
  async post(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.goodsReceiptsService.post(id, ctx.companyId, ctx.userId, idempotencyKey);
  }

  @Post(':id/cancel')
  @RequirePermissions('goods_receipts:void')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.goodsReceiptsService.cancel(id, ctx.companyId, ctx.userId);
  }
}
