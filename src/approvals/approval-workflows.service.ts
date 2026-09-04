import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateApprovalWorkflowDto } from './dto/create-approval-workflow.dto';
import { UpdateApprovalWorkflowDto } from './dto/update-approval-workflow.dto';

const WORKFLOW_INCLUDE = {
  steps: {
    orderBy: { stepNumber: 'asc' as const },
    include: { role: { select: { id: true, code: true, name: true } } },
  },
  _count: { select: { steps: true } },
} as const;

@Injectable()
export class ApprovalWorkflowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateApprovalWorkflowDto, userId: string) {
    const existing = await this.prisma.approvalWorkflow.findFirst({
      where: { companyId, documentType: dto.documentType, name: dto.name },
    });
    if (existing) {
      throw new AppException('DUPLICATE', 'Workflow with this name and document type already exists', 409, { workflowId: existing.id });
    }

    if (dto.steps.some((s) => s.roleId)) {
      const roleIds = dto.steps.filter((s) => s.roleId).map((s) => s.roleId!) as string[];
      const roles = await this.prisma.role.findMany({ where: { id: { in: [...new Set(roleIds)] } } });
      if (roles.length !== new Set(roleIds).size) {
        throw new AppException('INVALID_REFERENCE', 'One or more referenced roles do not exist', 400);
      }
    }

    const workflow = await this.prisma.approvalWorkflow.create({
      data: {
        companyId,
        documentType: dto.documentType,
        name: dto.name,
        steps: {
          create: dto.steps.map((step, idx) => ({
            stepNumber: idx + 1,
            roleId: step.roleId ?? null,
            minimumApprovals: step.minimumApprovals ?? 1,
          })),
        },
      },
      include: WORKFLOW_INCLUDE,
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'approval_workflows',
      recordId: workflow.id,
      action: 'insert',
      newData: { documentType: dto.documentType, name: dto.name, stepCount: dto.steps.length },
    });
    return workflow;
  }

  async list(companyId: string, pagination: PaginationDto, documentType?: string, search?: string) {
    const where: Prisma.ApprovalWorkflowWhereInput = {
      companyId,
      ...(documentType ? { documentType } : {}),
      ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.approvalWorkflow.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'approvalRequest', { documentType: 'asc' }),
        ...pageParams(pagination),
        include: WORKFLOW_INCLUDE,
      }),
      this.prisma.approvalWorkflow.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const workflow = await this.prisma.approvalWorkflow.findFirst({
      where: { id, companyId },
      include: WORKFLOW_INCLUDE,
    });
    if (!workflow) {
      throw new AppException('NOT_FOUND', 'Approval workflow not found', 404);
    }
    return workflow;
  }

  async update(id: string, companyId: string, dto: UpdateApprovalWorkflowDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.approvalWorkflow.findFirst({
        where: { id, companyId },
        include: { steps: true },
      });
      if (!existing) {
        throw new AppException('NOT_FOUND', 'Approval workflow not found', 404);
      }

      if (dto.steps) {
        const pendingRequests = await tx.approvalRequest.findFirst({
          where: { workflowId: id, status: 'pending' },
        });
        if (pendingRequests) {
          throw new AppException('INVALID_STATE', 'Cannot modify steps while workflow has pending approval requests', 422);
        }
      }

      const data: Prisma.ApprovalWorkflowUpdateInput = {};
      if (dto.isActive !== undefined) data.isActive = dto.isActive;
      if (dto.steps) {
        await tx.approvalStep.deleteMany({ where: { workflowId: id } });
        data.steps = {
          create: dto.steps.map((step, idx) => ({
            stepNumber: idx + 1,
            roleId: step.roleId ?? null,
            minimumApprovals: step.minimumApprovals ?? 1,
          })),
        };
      }

      const updated = await tx.approvalWorkflow.update({
        where: { id },
        data,
        include: WORKFLOW_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'approval_workflows',
        recordId: id,
        action: 'update',
        newData: { isActive: updated.isActive, stepCount: updated.steps.length },
      });
      return updated;
    });
  }
}