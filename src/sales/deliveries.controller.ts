import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateDeliveryDto } from './dto/create-delivery.dto';
import { DeliveriesService } from './deliveries.service';

@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Post()
  @RequirePermissions('deliveries:create')
  async create(@Body() dto: CreateDeliveryDto, @AuthContext() ctx: AuthContext) {
    return this.deliveriesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  @RequirePermissions('deliveries:read')
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.deliveriesService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  @RequirePermissions('deliveries:read')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.deliveriesService.findOne(id, ctx.companyId);
  }

  @Post(':id/pack')
  @RequirePermissions('deliveries:ship')
  async pack(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.deliveriesService.pack(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/ship')
  @RequirePermissions('deliveries:ship')
  async ship(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.deliveriesService.ship(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/complete')
  @RequirePermissions('deliveries:ship')
  async complete(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.deliveriesService.complete(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('deliveries:ship')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.deliveriesService.cancel(id, ctx.companyId, ctx.userId);
  }
}
