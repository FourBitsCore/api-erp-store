import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { PurchaseOrdersService } from './purchase-orders.service';

@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrdersService: PurchaseOrdersService) {}

  @Post()
  @RequirePermissions('purchase_orders:create')
  async create(@Body() dto: CreatePurchaseOrderDto, @AuthContext() ctx: AuthContext) {
    return this.purchaseOrdersService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.purchaseOrdersService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseOrdersService.findOne(id, ctx.companyId);
  }

  @Patch(':id')
  @RequirePermissions('purchase_orders:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePurchaseOrderDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.purchaseOrdersService.update(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/submit')
  @RequirePermissions('purchase_orders:update')
  async submit(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseOrdersService.submit(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/approve')
  @RequirePermissions('purchase_orders:approve')
  async approve(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseOrdersService.approve(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('purchase_orders:update')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseOrdersService.cancel(id, ctx.companyId, ctx.userId);
  }
}
