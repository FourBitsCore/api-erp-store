import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateSalesOrderDto } from './dto/create-sales-order.dto';
import { SalesOrdersService } from './sales-orders.service';

@Controller('sales-orders')
export class SalesOrdersController {
  constructor(private readonly salesOrdersService: SalesOrdersService) {}

  @Post()
  @RequirePermissions('sales_orders:create')
  async create(@Body() dto: CreateSalesOrderDto, @AuthContext() ctx: AuthContext) {
    return this.salesOrdersService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  @RequirePermissions('sales_orders:read')
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.salesOrdersService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  @RequirePermissions('sales_orders:read')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.salesOrdersService.findOne(id, ctx.companyId);
  }

  @Patch(':id')
  @RequirePermissions('sales_orders:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSalesOrderDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.salesOrdersService.update(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/confirm')
  @RequirePermissions('sales_orders:approve')
  async confirm(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.salesOrdersService.confirm(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('sales_orders:update')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.salesOrdersService.cancel(id, ctx.companyId, ctx.userId);
  }
}
