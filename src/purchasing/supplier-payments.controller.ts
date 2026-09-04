import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateSupplierPaymentDto } from './dto/create-supplier-payment.dto';
import { SupplierPaymentsService } from './supplier-payments.service';

@Controller('supplier-payments')
export class SupplierPaymentsController {
  constructor(private readonly supplierPaymentsService: SupplierPaymentsService) {}

  @Post()
  @RequirePermissions('supplier_payments:create')
  async create(
    @Body() dto: CreateSupplierPaymentDto,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.supplierPaymentsService.create(ctx.companyId, dto, ctx.userId, idempotencyKey);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext, @Query() pagination: PaginationDto) {
    return this.supplierPaymentsService.list(ctx.companyId, pagination);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.supplierPaymentsService.findOne(id, ctx.companyId);
  }

  @Post(':id/void')
  @RequirePermissions('supplier_payments:void')
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.supplierPaymentsService.void(id, ctx.companyId, ctx.userId, idempotencyKey);
  }
}
