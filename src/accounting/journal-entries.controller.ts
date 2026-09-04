import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { CreateJournalEntryDto } from './dto/create-journal-entry.dto';
import { JournalEntriesService } from './journal-entries.service';

@Controller('journal-entries')
export class JournalEntriesController {
  constructor(private readonly journalEntriesService: JournalEntriesService) {}

  @Post()
  @RequirePermissions('journal_entries:create')
  async create(@Body() dto: CreateJournalEntryDto, @AuthContext() ctx: AuthContext) {
    return this.journalEntriesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.journalEntriesService.list(ctx.companyId, pagination, status, from, to);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.journalEntriesService.findOne(id, ctx.companyId);
  }

  @Post(':id/post')
  @RequirePermissions('journal_entries:post')
  async post(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.journalEntriesService.post(id, ctx.companyId, ctx.userId, idempotencyKey);
  }

  @Post(':id/void')
  @RequirePermissions('journal_entries:void')
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.journalEntriesService.void(id, ctx.companyId, ctx.userId, idempotencyKey);
  }
}
