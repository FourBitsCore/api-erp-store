import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { AccountsService } from './accounts.service';

@Controller('chart-of-accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  @RequirePermissions('accounts:create')
  async create(@Body() dto: CreateAccountDto, @AuthContext() ctx: AuthContext) {
    return this.accountsService.create(ctx.companyId, dto);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query('type') type?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.accountsService.list(ctx.companyId, type, activeOnly === 'true');
  }

  @Patch(':id')
  @RequirePermissions('accounts:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.accountsService.update(id, ctx.companyId, dto);
  }
}
