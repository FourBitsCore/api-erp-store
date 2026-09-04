import { Global, Module } from '@nestjs/common';
import { DocNumberService } from './services/doc-number.service';
import { IdempotencyService } from './services/idempotency.service';

@Global()
@Module({
  providers: [DocNumberService, IdempotencyService],
  exports: [DocNumberService, IdempotencyService],
})
export class CommonModule {}
