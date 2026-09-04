import { Controller, Get } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PurchaseReportsService } from './purchase-reports.service';

@Controller('purchase-reports')
export class PurchaseReportsController {
  constructor(private readonly purchaseReportsService: PurchaseReportsService) {}

  @Get('payables')
  @RequirePermissions('reports:read')
  async payables(@AuthContext() ctx: AuthContext) {
    return this.purchaseReportsService.payables(ctx.companyId);
  }
}
