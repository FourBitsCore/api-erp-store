import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreatePurchaseInvoiceDto } from './dto/create-purchase-invoice.dto';
import { PurchaseInvoicesService } from './purchase-invoices.service';

@Controller('purchase-invoices')
export class PurchaseInvoicesController {
  constructor(private readonly purchaseInvoicesService: PurchaseInvoicesService) {}

  @Post()
  @RequirePermissions('purchase_invoices:create')
  async create(@Body() dto: CreatePurchaseInvoiceDto, @AuthContext() ctx: AuthContext) {
    return this.purchaseInvoicesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.purchaseInvoicesService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.purchaseInvoicesService.findOne(id, ctx.companyId);
  }

  @Post(':id/post')
  @RequirePermissions('purchase_invoices:post')
  async post(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.purchaseInvoicesService.post(id, ctx.companyId, ctx.userId, idempotencyKey);
  }

  @Post(':id/void')
  @RequirePermissions('purchase_invoices:void')
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.purchaseInvoicesService.void(id, ctx.companyId, ctx.userId, idempotencyKey);
  }
}
