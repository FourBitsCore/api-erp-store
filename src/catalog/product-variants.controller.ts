import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { ListProductVariantsDto } from './dto/list-product-variants.dto';
import { UpdateProductVariantDto } from './dto/update-product-variant.dto';
import { ProductVariantsService } from './product-variants.service';

@Controller()
export class ProductVariantsController {
  constructor(private readonly productVariantsService: ProductVariantsService) {}

  @Post('products/:productId/variants')
  @RequirePermissions('product_variants:create')
  async create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductVariantDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.productVariantsService.create(productId, dto, ctx);
  }

  @Get('product-variants')
  async list(@Query() dto: ListProductVariantsDto, @AuthContext() ctx: AuthContext) {
    return this.productVariantsService.list(dto, ctx);
  }

  @Patch('product-variants/:id')
  @RequirePermissions('product_variants:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductVariantDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.productVariantsService.update(id, dto, ctx);
  }

  @Post('product-variants/:id/deactivate')
  @RequirePermissions('product_variants:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.productVariantsService.deactivate(id, ctx);
  }
}
