import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { BillOfMaterialsController } from './bill-of-materials.controller';
import { BillOfMaterialsService } from './bill-of-materials.service';
import { ProductionOrdersController } from './production-orders.controller';
import { ProductionOrdersService } from './production-orders.service';
import { WorkCentersController } from './work-centers.controller';
import { WorkCentersService } from './work-centers.service';

@Module({
  imports: [InventoryModule],
  controllers: [
    WorkCentersController,
    BillOfMaterialsController,
    ProductionOrdersController,
  ],
  providers: [WorkCentersService, BillOfMaterialsService, ProductionOrdersService],
})
export class ProductionModule {}