import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { ApprovalRequestsService } from './approval-requests.service';

class ApproveRejectDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

class SubmitApprovalDto {
  @IsString()
  @MaxLength(50)
  documentType!: string;

  @IsUUID()
  documentId!: string;

  @IsUUID()
  workflowId!: string;
}

@Controller('approval-requests')
export class ApprovalRequestsController {
  constructor(private readonly approvalRequestsService: ApprovalRequestsService) {}

  @Post()
  @RequirePermissions('approval_requests:create')
  async submit(@Body() dto: SubmitApprovalDto, @AuthContext() ctx: AuthContext) {
    return this.approvalRequestsService.submit(
      ctx.companyId,
      dto.documentType,
      dto.documentId,
      dto.workflowId,
      ctx.userId,
    );
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('documentType') documentType?: string,
    @Query('status') status?: string,
  ) {
    return this.approvalRequestsService.list(ctx.companyId, pagination, documentType, status);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.approvalRequestsService.findOne(id, ctx.companyId);
  }

  @Post(':id/approve')
  @RequirePermissions('approval_requests:approve')
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveRejectDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.approvalRequestsService.approve(id, ctx.companyId, ctx.userId, dto.notes);
  }

  @Post(':id/reject')
  @RequirePermissions('approval_requests:approve')
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveRejectDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.approvalRequestsService.reject(id, ctx.companyId, ctx.userId, dto.notes);
  }

  @Post(':id/cancel')
  @RequirePermissions('approval_requests:create')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.approvalRequestsService.cancel(id, ctx.companyId, ctx.userId);
  }
}