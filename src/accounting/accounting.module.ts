import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AccountingSettingsController } from './accounting-settings.controller';
import { AccountingSettingsService } from './accounting-settings.service';
import { CashAccountsController } from './cash-accounts.controller';
import { CashAccountsService } from './cash-accounts.service';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';
import { FiscalPeriodsController } from './fiscal-periods.controller';
import { FiscalPeriodsService } from './fiscal-periods.service';
import { JournalEntriesController } from './journal-entries.controller';
import { JournalEntriesService } from './journal-entries.service';
import { JournalService } from './journal.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  controllers: [
    AccountsController,
    FiscalPeriodsController,
    JournalEntriesController,
    AccountingSettingsController,
    ReportsController,
    ExpensesController,
    CashAccountsController,
  ],
  providers: [
    AccountsService,
    FiscalPeriodsService,
    JournalEntriesService,
    JournalService,
    AccountingSettingsService,
    ReportsService,
    ExpensesService,
    CashAccountsService,
  ],
  exports: [JournalService, AccountingSettingsService],
})
export class AccountingModule {}
