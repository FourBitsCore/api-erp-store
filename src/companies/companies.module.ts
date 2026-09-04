import { Module } from '@nestjs/common';
import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { WarehousesController } from './warehouses.controller';
import { WarehousesService } from './warehouses.service';

@Module({
  controllers: [
    CompaniesController,
    BranchesController,
    WarehousesController,
    UsersController,
  ],
  providers: [CompaniesService, BranchesService, WarehousesService, UsersService],
  exports: [CompaniesService, WarehousesService],
})
export class CompaniesModule {}
