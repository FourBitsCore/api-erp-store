import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateFiscalPeriodDto } from './dto/create-fiscal-period.dto';
import { FiscalPeriodsService } from './fiscal-periods.service';

@Controller('fiscal-periods')
export class FiscalPeriodsController {
  constructor(private readonly fiscalPeriodsService: FiscalPeriodsService) {}

  @Post()
  @RequirePermissions('fiscal_periods:create')
  async create(@Body() dto: CreateFiscalPeriodDto, @AuthContext() ctx: AuthContext) {
    return this.fiscalPeriodsService.create(ctx.companyId, dto);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext) {
    return this.fiscalPeriodsService.list(ctx.companyId);
  }

  @Post(':id/close')
  @RequirePermissions('fiscal_periods:update')
  async close(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.fiscalPeriodsService.close(id, ctx.companyId);
  }

  @Post(':id/open')
  @RequirePermissions('fiscal_periods:update')
  async open(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.fiscalPeriodsService.open(id, ctx.companyId);
  }
}
