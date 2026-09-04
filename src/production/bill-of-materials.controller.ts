import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { BillOfMaterialsService } from './bill-of-materials.service';
import { CreateBillOfMaterialDto } from './dto/create-bill-of-material.dto';

@Controller('bill-of-materials')
export class BillOfMaterialsController {
  constructor(private readonly billOfMaterialsService: BillOfMaterialsService) {}

  @Post()
  @RequirePermissions('bill_of_materials:create')
  async create(@Body() dto: CreateBillOfMaterialDto, @AuthContext() ctx: AuthContext) {
    return this.billOfMaterialsService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('search') search?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.billOfMaterialsService.list(ctx.companyId, pagination, search, activeOnly === 'true');
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.billOfMaterialsService.findOne(id, ctx.companyId);
  }

  @Post(':id/deactivate')
  @RequirePermissions('bill_of_materials:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.billOfMaterialsService.deactivate(id, ctx.companyId, ctx.userId);
  }

  @Post(':id/reactivate')
  @RequirePermissions('bill_of_materials:update')
  async reactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.billOfMaterialsService.reactivate(id, ctx.companyId, ctx.userId);
  }
}