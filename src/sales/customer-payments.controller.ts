import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateCustomerPaymentDto } from './dto/create-customer-payment.dto';
import { CustomerPaymentsService } from './customer-payments.service';

@Controller('customer-payments')
export class CustomerPaymentsController {
  constructor(private readonly customerPaymentsService: CustomerPaymentsService) {}

  @Post()
  @RequirePermissions('customer_payments:create')
  async create(
    @Body() dto: CreateCustomerPaymentDto,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.customerPaymentsService.create(ctx.companyId, dto, ctx.userId, idempotencyKey);
  }

  @Get()
  @RequirePermissions('customer_payments:read')
  async list(@AuthContext() ctx: AuthContext, @Query() pagination: PaginationDto) {
    return this.customerPaymentsService.list(ctx.companyId, pagination);
  }

  @Get(':id')
  @RequirePermissions('customer_payments:read')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.customerPaymentsService.findOne(id, ctx.companyId);
  }

  @Post(':id/void')
  @RequirePermissions('customer_payments:void')
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.customerPaymentsService.void(id, ctx.companyId, ctx.userId, idempotencyKey);
  }
}
