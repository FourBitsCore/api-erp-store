import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateStockOpnameDto } from './dto/create-stock-opname.dto';
import { SubmitOpnameCountsDto } from './dto/submit-opname-counts.dto';
import { StockOpnamesService } from './stock-opnames.service';

@Controller('stock-opnames')
export class StockOpnamesController {
  constructor(private readonly stockOpnamesService: StockOpnamesService) {}

  @Post()
  @RequirePermissions('stock_opnames:create')
  async create(@Body() dto: CreateStockOpnameDto, @AuthContext() ctx: AuthContext) {
    return this.stockOpnamesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext, @Query() pagination: PaginationDto, @Query('status') status?: string) {
    return this.stockOpnamesService.list(ctx.companyId, pagination, status);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockOpnamesService.findOne(id, ctx.companyId);
  }

  @Put(':id/counts')
  @RequirePermissions('stock_opnames:create')
  async submitCounts(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitOpnameCountsDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.stockOpnamesService.submitCounts(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/approve')
  @RequirePermissions('stock_opnames:approve')
  async approve(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockOpnamesService.approve(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('stock_opnames:approve')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.stockOpnamesService.cancel(id, ctx.companyId, ctx.userId);
  }
}
