import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto';
import { WarehousesService } from './warehouses.service';

@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly warehousesService: WarehousesService) {}

  @Post()
  @RequirePermissions('warehouses:create')
  async create(@Body() dto: CreateWarehouseDto, @AuthContext() ctx: AuthContext) {
    return this.warehousesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext) {
    return this.warehousesService.list(ctx.companyId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.warehousesService.findOne(id, ctx.companyId);
  }

  @Patch(':id')
  @RequirePermissions('warehouses:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWarehouseDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.warehousesService.update(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/deactivate')
  @RequirePermissions('warehouses:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.warehousesService.deactivate(id, ctx.companyId, ctx.userId);
  }
}
