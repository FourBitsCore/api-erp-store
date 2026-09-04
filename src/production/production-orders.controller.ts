import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { ConsumeMaterialsDto, ProductionOrderRequestDto } from './dto/manage-production-order.dto';
import { ProductionOrdersService } from './production-orders.service';

@Controller('production-orders')
export class ProductionOrdersController {
  constructor(private readonly productionOrdersService: ProductionOrdersService) {}

  @Post()
  @RequirePermissions('production_orders:create')
  async create(@Body() dto: ProductionOrderRequestDto, @AuthContext() ctx: AuthContext) {
    return this.productionOrdersService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.productionOrdersService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productionOrdersService.findOne(id, ctx.companyId);
  }

  @Post(':id/plan')
  @RequirePermissions('production_orders:update')
  async plan(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productionOrdersService.plan(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/consume')
  @RequirePermissions('production_orders:update')
  async consumeMaterials(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConsumeMaterialsDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.productionOrdersService.consumeMaterials(id, ctx.companyId, ctx.userId, dto);
  }

  @Post(':id/complete')
  @RequirePermissions('production_orders:update')
  async complete(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productionOrdersService.complete(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('production_orders:update')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productionOrdersService.cancel(id, ctx.companyId, ctx.userId);
  }
}