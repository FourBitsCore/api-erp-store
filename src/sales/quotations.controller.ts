import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { QuotationsService } from './quotations.service';

@Controller('quotations')
export class QuotationsController {
  constructor(private readonly quotationsService: QuotationsService) {}

  @Post()
  @RequirePermissions('quotations:create')
  async create(@Body() dto: CreateQuotationDto, @AuthContext() ctx: AuthContext) {
    return this.quotationsService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  @RequirePermissions('quotations:read')
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.quotationsService.list(ctx.companyId, pagination, status, search);
  }

  @Get(':id')
  @RequirePermissions('quotations:read')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.quotationsService.findOne(id, ctx.companyId);
  }

  @Patch(':id')
  @RequirePermissions('quotations:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateQuotationDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.quotationsService.update(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/send')
  @RequirePermissions('quotations:update')
  async send(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.quotationsService.send(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/accept')
  @RequirePermissions('quotations:update')
  async accept(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.quotationsService.accept(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/reject')
  @RequirePermissions('quotations:update')
  async reject(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.quotationsService.reject(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/cancel')
  @RequirePermissions('quotations:update')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.quotationsService.cancel(id, ctx.companyId, ctx.userId);
  }
}
