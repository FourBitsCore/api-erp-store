import { Controller, Get } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { SalesReportsService } from './sales-reports.service';

@Controller('sales-reports')
export class SalesReportsController {
  constructor(private readonly salesReportsService: SalesReportsService) {}

  @Get('receivables')
  @RequirePermissions('reports:read')
  async receivables(@AuthContext() ctx: AuthContext) {
    return this.salesReportsService.receivables(ctx.companyId);
  }
}
