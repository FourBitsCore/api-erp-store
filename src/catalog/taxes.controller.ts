import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateTaxDto } from './dto/create-tax.dto';
import { ListTaxesDto } from './dto/list-taxes.dto';
import { UpdateTaxDto } from './dto/update-tax.dto';
import { TaxesService } from './taxes.service';

@Controller('taxes')
export class TaxesController {
  constructor(private readonly taxesService: TaxesService) {}

  @Post()
  @RequirePermissions('taxes:create')
  async create(@Body() dto: CreateTaxDto, @AuthContext() ctx: AuthContext) {
    return this.taxesService.create(dto, ctx);
  }

  @Get()
  async list(@Query() dto: ListTaxesDto, @AuthContext() ctx: AuthContext) {
    return this.taxesService.list(dto, ctx);
  }

  @Patch(':id')
  @RequirePermissions('taxes:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaxDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.taxesService.update(id, dto, ctx);
  }
}
