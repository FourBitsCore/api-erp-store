import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { SkipCompany } from '../common/decorators/skip-company.decorator';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';

@Controller('companies')
@SkipCompany()
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post()
  @RequirePermissions('companies:create')
  async create(@Body() dto: CreateCompanyDto, @AuthContext() ctx: AuthContext) {
    return this.companiesService.create(dto, ctx.userId);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext) {
    return this.companiesService.listForUser(ctx.userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.companiesService.findOne(id, ctx.userId);
  }

  @Patch(':id')
  @RequirePermissions('companies:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyDto,
    @AuthContext() ctx: AuthContext,
  ) {
    await this.companiesService.findOne(id, ctx.userId);
    return this.companiesService.update(id, dto, ctx.userId);
  }

  @Post(':id/deactivate')
  @RequirePermissions('companies:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    await this.companiesService.findOne(id, ctx.userId);
    return this.companiesService.deactivate(id, ctx.userId);
  }
}
