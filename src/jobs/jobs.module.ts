import { Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';

@Module({})
export class JobsModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsModule.name);
  private queue?: Queue;
  private worker?: Worker;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const url = this.config.get<string>('REDIS_URL');
    if (!url) {
      this.logger.warn('REDIS_URL is not set; background jobs are disabled');
      return;
    }
    const connection = new Redis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue('erp-jobs', { connection });
    this.worker = new Worker(
      'erp-jobs',
      async (job) => {
        this.logger.log(`Processing job ${job.name} (${job.id})`);
      },
      { connection: new Redis(url, { maxRetriesPerRequest: null }) },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }
}
