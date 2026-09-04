import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { Tx } from '../prisma/tx';

const REQUEST_INCLUDE = {
  workflow: {
    select: {
      id: true,
      documentType: true,
      name: true,
      steps: {
        orderBy: { stepNumber: 'asc' as const },
        include: { role: { select: { id: true, code: true, name: true } } },
      },
    },
  },
  approvalActions: {
    orderBy: { actedAt: 'desc' as const },
    include: {
      approvalRequest: false,
    },
  },
} as const;

@Injectable()
export class ApprovalRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async submit(
    companyId: string,
    documentType: string,
    documentId: string,
    workflowId: string,
    userId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const workflow = await tx.approvalWorkflow.findFirst({
        where: { id: workflowId, companyId, documentType, isActive: true },
      });
      if (!workflow) {
        throw new AppException('INVALID_REFERENCE', 'Active approval workflow not found for this document type', 400);
      }

      const existingRequest = await tx.approvalRequest.findFirst({
        where: {
          companyId,
          documentType,
          documentId,
          status: 'pending',
        },
      });
      if (existingRequest) {
        throw new AppException('DUPLICATE', 'This document already has a pending approval request', 409, {
          requestId: existingRequest.id,
        });
      }

      const request = await tx.approvalRequest.create({
        data: {
          companyId,
          workflowId: workflow.id,
          documentType,
          documentId,
          currentStep: 1,
          status: 'pending',
          requestedBy: userId,
        },
        include: REQUEST_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'approval_requests',
        recordId: request.id,
        action: 'insert',
        newData: { documentType, documentId, workflowId: workflow.id, status: 'pending' },
      });

      return request;
    });
  }

  async approve(
    requestId: string,
    companyId: string,
    userId: string,
    notes?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.approvalRequest.findFirst({
        where: { id: requestId, companyId },
        include: {
          workflow: {
            include: { steps: { orderBy: { stepNumber: 'asc' as const } } },
          },
          approvalActions: true,
        },
      });
      if (!request) {
        throw new AppException('NOT_FOUND', 'Approval request not found', 404);
      }
      if (request.status !== 'pending') {
        throw new AppException('INVALID_STATE', 'Only pending approval requests can be acted upon', 422);
      }

      const currentStepDef = request.workflow.steps.find((s) => s.stepNumber === request.currentStep);
      if (!currentStepDef) {
        throw new AppException('INVALID_STATE', 'Workflow step definition not found', 500);
      }

      if (currentStepDef.roleId) {
        const hasRole = await tx.userRole.findFirst({
          where: {
            userId,
            roleId: currentStepDef.roleId,
            OR: [{ companyId: null }, { companyId }],
          },
        });
        if (!hasRole) {
          throw new AppException('FORBIDDEN', 'You do not have the required role for this approval step', 403);
        }
      }

      const existingAction = request.approvalActions.find(
        (a) => a.stepNumber === request.currentStep && a.actedBy === userId && a.action === 'approved',
      );
      if (existingAction) {
        throw new AppException('DUPLICATE', 'You have already approved this step', 409);
      }

      await tx.approvalAction.create({
        data: {
          approvalRequestId: request.id,
          stepNumber: request.currentStep,
          actedBy: userId,
          action: 'approved',
          notes: notes ?? null,
        },
      });

      const approvalsOnStep = await tx.approvalAction.count({
        where: {
          approvalRequestId: request.id,
          stepNumber: request.currentStep,
          action: 'approved',
        },
      });

      const isLastStep = request.currentStep >= request.workflow.steps.length;
      const stepMetMinimum = approvalsOnStep >= currentStepDef.minimumApprovals;

      let updatedRequest;
      if (isLastStep && stepMetMinimum) {
        updatedRequest = await tx.approvalRequest.update({
          where: { id: requestId },
          data: { status: 'approved' },
          include: REQUEST_INCLUDE,
        });
      } else if (stepMetMinimum) {
        updatedRequest = await tx.approvalRequest.update({
          where: { id: requestId },
          data: { currentStep: request.currentStep + 1 },
          include: REQUEST_INCLUDE,
        });
      } else {
        updatedRequest = await tx.approvalRequest.findFirst({
          where: { id: requestId },
          include: REQUEST_INCLUDE,
        });
      }

      await this.audit.log({
        companyId,
        userId,
        tableName: 'approval_requests',
        recordId: requestId,
        action: 'update',
        newData: {
          action: 'approved',
          stepNumber: request.currentStep,
          newStatus: updatedRequest?.status,
          currentStep: updatedRequest?.currentStep,
        },
      });

      return updatedRequest;
    });
  }

  async reject(
    requestId: string,
    companyId: string,
    userId: string,
    notes?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.approvalRequest.findFirst({
        where: { id: requestId, companyId },
        include: {
          workflow: {
            include: { steps: { orderBy: { stepNumber: 'asc' as const } } },
          },
        },
      });
      if (!request) {
        throw new AppException('NOT_FOUND', 'Approval request not found', 404);
      }
      if (request.status !== 'pending') {
        throw new AppException('INVALID_STATE', 'Only pending approval requests can be rejected', 422);
      }

      const currentStepDef = request.workflow.steps.find((s) => s.stepNumber === request.currentStep);
      if (!currentStepDef) {
        throw new AppException('INVALID_STATE', 'Workflow step definition not found', 500);
      }

      if (currentStepDef.roleId) {
        const hasRole = await tx.userRole.findFirst({
          where: {
            userId,
            roleId: currentStepDef.roleId,
            OR: [{ companyId: null }, { companyId }],
          },
        });
        if (!hasRole) {
          throw new AppException('FORBIDDEN', 'You do not have the required role for this approval step', 403);
        }
      }

      await tx.approvalAction.create({
        data: {
          approvalRequestId: request.id,
          stepNumber: request.currentStep,
          actedBy: userId,
          action: 'rejected',
          notes: notes ?? null,
        },
      });

      const updated = await tx.approvalRequest.update({
        where: { id: requestId },
        data: { status: 'rejected' },
        include: REQUEST_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'approval_requests',
        recordId: requestId,
        action: 'update',
        newData: { action: 'rejected', status: 'rejected' },
      });

      return updated;
    });
  }

  async cancel(requestId: string, companyId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.approvalRequest.findFirst({
        where: { id: requestId, companyId },
      });
      if (!request) {
        throw new AppException('NOT_FOUND', 'Approval request not found', 404);
      }
      if (request.status !== 'pending') {
        throw new AppException('INVALID_STATE', 'Only pending approval requests can be cancelled', 422);
      }

      const updated = await tx.approvalRequest.update({
        where: { id: requestId },
        data: { status: 'cancelled' },
        include: REQUEST_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'approval_requests',
        recordId: requestId,
        action: 'update',
        newData: { status: 'cancelled' },
      });

      return updated;
    });
  }

  async list(
    companyId: string,
    pagination: PaginationDto,
    documentType?: string,
    status?: string,
  ) {
    const where: Prisma.ApprovalRequestWhereInput = {
      companyId,
      ...(documentType ? { documentType } : {}),
      ...(status ? { status } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.approvalRequest.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'approvalRequest', { status: 'asc' }),
        ...pageParams(pagination),
        include: {
          workflow: { select: { id: true, name: true, documentType: true } },
          _count: { select: { approvalActions: true } },
        },
      }),
      this.prisma.approvalRequest.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const request = await this.prisma.approvalRequest.findFirst({
      where: { id, companyId },
      include: REQUEST_INCLUDE,
    });
    if (!request) {
      throw new AppException('NOT_FOUND', 'Approval request not found', 404);
    }
    return request;
  }
}