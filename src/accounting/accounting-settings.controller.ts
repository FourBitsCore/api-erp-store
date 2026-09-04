import { Body, Controller, Get, Put } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { UpdateAccountingSettingsDto } from './dto/update-accounting-settings.dto';
import { AccountingSettingsService } from './accounting-settings.service';

@Controller('accounting-settings')
export class AccountingSettingsController {
  constructor(private readonly settingsService: AccountingSettingsService) {}

  @Get()
  async get(@AuthContext() ctx: AuthContext) {
    return this.settingsService.get(ctx.companyId);
  }

  @Put()
  @RequirePermissions('accounting_settings:update')
  async update(@Body() dto: UpdateAccountingSettingsDto, @AuthContext() ctx: AuthContext) {
    return this.settingsService.update(ctx.companyId, dto);
  }
}
