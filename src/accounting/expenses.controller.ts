import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { ExpensesService } from './expenses.service';
import { CreateExpenseDto } from './dto/create-expense.dto';

@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Post()
  @RequirePermissions('expenses:create')
  async create(@Body() dto: CreateExpenseDto, @AuthContext() ctx: AuthContext) {
    return this.expensesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.expensesService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.expensesService.findOne(id, ctx.companyId);
  }

  @Post(':id/post')
  @RequirePermissions('expenses:post')
  async post(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.expensesService.post(id, ctx.companyId, ctx.userId, idempotencyKey);
  }

  @Post(':id/void')
  @RequirePermissions('expenses:void')
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.expensesService.void(id, ctx.companyId, ctx.userId, idempotencyKey);
  }
}