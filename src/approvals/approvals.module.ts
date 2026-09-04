import { Module } from '@nestjs/common';
import { ApprovalRequestsController } from './approval-requests.controller';
import { ApprovalRequestsService } from './approval-requests.service';
import { ApprovalWorkflowsController } from './approval-workflows.controller';
import { ApprovalWorkflowsService } from './approval-workflows.service';

@Module({
  controllers: [ApprovalWorkflowsController, ApprovalRequestsController],
  providers: [ApprovalWorkflowsService, ApprovalRequestsService],
  exports: [ApprovalRequestsService],
})
export class ApprovalsModule {}