import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { ApprovalWorkflowsService } from './approval-workflows.service';
import { CreateApprovalWorkflowDto } from './dto/create-approval-workflow.dto';
import { UpdateApprovalWorkflowDto } from './dto/update-approval-workflow.dto';

@Controller('approval-workflows')
export class ApprovalWorkflowsController {
  constructor(private readonly approvalWorkflowsService: ApprovalWorkflowsService) {}

  @Post()
  @RequirePermissions('approval_workflows:create')
  async create(@Body() dto: CreateApprovalWorkflowDto, @AuthContext() ctx: AuthContext) {
    return this.approvalWorkflowsService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('documentType') documentType?: string,
    @Query('search') search?: string,
  ) {
    return this.approvalWorkflowsService.list(ctx.companyId, pagination, documentType, search);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.approvalWorkflowsService.findOne(id, ctx.companyId);
  }

  @Put(':id')
  @RequirePermissions('approval_workflows:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApprovalWorkflowDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.approvalWorkflowsService.update(id, ctx.companyId, dto, ctx.userId);
  }
}