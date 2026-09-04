import { Module } from '@nestjs/common';
import { StockBalancesController } from './stock-balances.controller';
import { StockOpnamesController } from './stock-opnames.controller';
import { StockOpnamesService } from './stock-opnames.service';
import { StockTransactionsController } from './stock-transactions.controller';
import { StockTransfersController } from './stock-transfers.controller';
import { StockTransfersService } from './stock-transfers.service';
import { StockService } from './stock.service';

@Module({
  controllers: [
    StockBalancesController,
    StockTransactionsController,
    StockTransfersController,
    StockOpnamesController,
  ],
  providers: [StockService, StockTransfersService, StockOpnamesService],
  exports: [StockService],
})
export class InventoryModule {}
