import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto';
import { ProductCategoriesService } from './product-categories.service';

@Controller('product-categories')
export class ProductCategoriesController {
  constructor(private readonly productCategoriesService: ProductCategoriesService) {}

  @Post()
  @RequirePermissions('products:create')
  async create(@Body() dto: CreateProductCategoryDto, @AuthContext() ctx: AuthContext) {
    return this.productCategoriesService.create(dto, ctx);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext) {
    return this.productCategoriesService.list(ctx);
  }

  @Patch(':id')
  @RequirePermissions('products:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductCategoryDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.productCategoriesService.update(id, dto, ctx);
  }
}
