import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { InventoryModule } from '../inventory/inventory.module';
import { CustomerPaymentsController } from './customer-payments.controller';
import { CustomerPaymentsService } from './customer-payments.service';
import { DeliveriesController } from './deliveries.controller';
import { DeliveriesService } from './deliveries.service';
import { QuotationsController } from './quotations.controller';
import { QuotationsService } from './quotations.service';
import { SalesInvoicesController } from './sales-invoices.controller';
import { SalesInvoicesService } from './sales-invoices.service';
import { SalesOrdersController } from './sales-orders.controller';
import { SalesOrdersService } from './sales-orders.service';
import { SalesReportsController } from './sales-reports.controller';
import { SalesReportsService } from './sales-reports.service';

@Module({
  imports: [InventoryModule, AccountingModule],
  controllers: [
    QuotationsController,
    SalesOrdersController,
    DeliveriesController,
    SalesInvoicesController,
    CustomerPaymentsController,
    SalesReportsController,
  ],
  providers: [
    QuotationsService,
    SalesOrdersService,
    DeliveriesService,
    SalesInvoicesService,
    CustomerPaymentsService,
    SalesReportsService,
  ],
})
export class SalesModule {}
