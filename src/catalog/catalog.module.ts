import { Module } from '@nestjs/common';
import { BrandsController } from './brands.controller';
import { BrandsService } from './brands.service';
import { PriceListsController } from './price-lists.controller';
import { PriceListsService } from './price-lists.service';
import { ProductCategoriesController } from './product-categories.controller';
import { ProductCategoriesService } from './product-categories.service';
import { ProductTypesController } from './product-types.controller';
import { ProductTypesService } from './product-types.service';
import { ProductVariantsController } from './product-variants.controller';
import { ProductVariantsService } from './product-variants.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { TaxesController } from './taxes.controller';
import { TaxesService } from './taxes.service';
import { UnitsController } from './units.controller';
import { UnitsService } from './units.service';

@Module({
  controllers: [
    ProductsController,
    ProductVariantsController,
    ProductCategoriesController,
    ProductTypesController,
    BrandsController,
    TaxesController,
    PriceListsController,
    UnitsController,
  ],
  providers: [
    ProductsService,
    ProductVariantsService,
    ProductCategoriesService,
    ProductTypesService,
    BrandsService,
    TaxesService,
    PriceListsService,
    UnitsService,
  ],
})
export class CatalogModule {}
