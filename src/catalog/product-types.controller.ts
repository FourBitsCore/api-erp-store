import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateProductTypeDto } from './dto/create-product-type.dto';
import { ListProductTypesDto } from './dto/list-product-types.dto';
import { UpdateProductTypeDto } from './dto/update-product-type.dto';
import { ProductTypesService } from './product-types.service';

@Controller('product-types')
export class ProductTypesController {
  constructor(private readonly productTypesService: ProductTypesService) {}

  @Post()
  @RequirePermissions('products:create')
  async create(@Body() dto: CreateProductTypeDto, @AuthContext() ctx: AuthContext) {
    return this.productTypesService.create(dto, ctx);
  }

  @Get()
  async list(@Query() dto: ListProductTypesDto, @AuthContext() ctx: AuthContext) {
    return this.productTypesService.list(dto, ctx);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productTypesService.findOne(id, ctx);
  }

  @Patch(':id')
  @RequirePermissions('products:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductTypeDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.productTypesService.update(id, dto, ctx);
  }

  @Post(':id/deactivate')
  @RequirePermissions('products:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productTypesService.deactivate(id, ctx);
  }
}
