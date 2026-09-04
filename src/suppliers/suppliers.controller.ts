import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { SuppliersService } from './suppliers.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Post()
  @RequirePermissions('suppliers:create')
  async create(@Body() dto: CreateSupplierDto, @AuthContext() ctx: AuthContext) {
    return this.suppliersService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.suppliersService.list(ctx.companyId, pagination, search, status);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.suppliersService.findOne(id, ctx.companyId);
  }

  @Patch(':id')
  @RequirePermissions('suppliers:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.suppliersService.update(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/deactivate')
  @RequirePermissions('suppliers:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.suppliersService.deactivate(id, ctx.companyId, ctx.userId);
  }
}
