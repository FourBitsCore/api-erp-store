import { Controller, Get, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('trial-balance')
  @RequirePermissions('reports:read')
  async trialBalance(@AuthContext() ctx: AuthContext, @Query('date') date?: string) {
    return this.reportsService.trialBalance(ctx.companyId, date);
  }

  @Get('general-ledger')
  @RequirePermissions('reports:read')
  async generalLedger(
    @AuthContext() ctx: AuthContext,
    @Query('accountId') accountId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.generalLedger(ctx.companyId, accountId, from, to);
  }
}
