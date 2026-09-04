import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsDto } from './dto/list-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @RequirePermissions('products:create')
  async create(@Body() dto: CreateProductDto, @AuthContext() ctx: AuthContext) {
    return this.productsService.create(dto, ctx);
  }

  @Get()
  async list(@Query() dto: ListProductsDto, @AuthContext() ctx: AuthContext) {
    return this.productsService.list(dto, ctx);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productsService.findOne(id, ctx);
  }

  @Patch(':id')
  @RequirePermissions('products:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.productsService.update(id, dto, ctx);
  }

  @Post(':id/deactivate')
  @RequirePermissions('products:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productsService.deactivate(id, ctx);
  }
}
