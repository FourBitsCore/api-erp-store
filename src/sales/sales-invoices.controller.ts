import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateSalesInvoiceDto } from './dto/create-sales-invoice.dto';
import { SalesInvoicesService } from './sales-invoices.service';

@Controller('sales-invoices')
export class SalesInvoicesController {
  constructor(private readonly salesInvoicesService: SalesInvoicesService) {}

  @Post()
  @RequirePermissions('sales_invoices:create')
  async create(@Body() dto: CreateSalesInvoiceDto, @AuthContext() ctx: AuthContext) {
    return this.salesInvoicesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  @RequirePermissions('sales_invoices:read')
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.salesInvoicesService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  @RequirePermissions('sales_invoices:read')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.salesInvoicesService.findOne(id, ctx.companyId);
  }

  @Post(':id/post')
  @RequirePermissions('sales_invoices:post')
  async post(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.salesInvoicesService.post(id, ctx.companyId, ctx.userId, idempotencyKey);
  }

  @Post(':id/void')
  @RequirePermissions('sales_invoices:void')
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.salesInvoicesService.void(id, ctx.companyId, ctx.userId, idempotencyKey);
  }
}
