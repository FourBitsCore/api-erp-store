import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateStockTransferDto } from './dto/create-stock-transfer.dto';
import { StockTransfersService } from './stock-transfers.service';

@Controller('stock-transfers')
export class StockTransfersController {
  constructor(private readonly stockTransfersService: StockTransfersService) {}

  @Post()
  @RequirePermissions('stock_transfers:create')
  async create(@Body() dto: CreateStockTransferDto, @AuthContext() ctx: AuthContext) {
    return this.stockTransfersService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext, @Query() pagination: PaginationDto, @Query('status') status?: string) {
    return this.stockTransfersService.list(ctx.companyId, pagination, status);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockTransfersService.findOne(id, ctx.companyId);
  }

  @Post(':id/approve')
  @RequirePermissions('stock_transfers:approve')
  async approve(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockTransfersService.approve(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/ship')
  @RequirePermissions('stock_transfers:approve')
  async ship(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockTransfersService.ship(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/complete')
  @RequirePermissions('stock_transfers:approve')
  async complete(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockTransfersService.complete(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('stock_transfers:approve')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockTransfersService.cancel(id, ctx.companyId, ctx.userId);
  }
}
