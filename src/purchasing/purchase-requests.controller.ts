import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { ConvertPurchaseRequestDto } from './dto/convert-purchase-request.dto';
import { CreatePurchaseRequestDto } from './dto/create-purchase-request.dto';
import { PurchaseRequestsService } from './purchase-requests.service';

@Controller('purchase-requests')
export class PurchaseRequestsController {
  constructor(private readonly purchaseRequestsService: PurchaseRequestsService) {}

  @Post()
  @RequirePermissions('purchase_requests:create')
  async create(@Body() dto: CreatePurchaseRequestDto, @AuthContext() ctx: AuthContext) {
    return this.purchaseRequestsService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.purchaseRequestsService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseRequestsService.findOne(id, ctx.companyId);
  }

  @Post(':id/submit')
  @RequirePermissions('purchase_requests:create')
  async submit(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseRequestsService.submit(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/approve')
  @RequirePermissions('purchase_requests:approve')
  async approve(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseRequestsService.approve(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/reject')
  @RequirePermissions('purchase_requests:approve')
  async reject(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseRequestsService.reject(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('purchase_requests:approve')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseRequestsService.cancel(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/convert')
  @RequirePermissions('purchase_orders:create')
  async convert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertPurchaseRequestDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.purchaseRequestsService.convert(id, ctx.companyId, dto, ctx.userId);
  }
}
