import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { ConvertPurchaseRequestDto } from './dto/convert-purchase-request.dto';
import { CreatePurchaseRequestDto } from './dto/create-purchase-request.dto';
import { PurchaseOrdersService } from './purchase-orders.service';
import { resolveActiveVariants } from './utils/refs';

const PURCHASE_REQUEST_LIST_INCLUDE = {
  branch: { select: { id: true, code: true, name: true } },
  _count: { select: { items: true } },
} as const;

const PURCHASE_REQUEST_DETAIL_INCLUDE = {
  branch: { select: { id: true, code: true, name: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

@Injectable()
export class PurchaseRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchaseOrdersService: PurchaseOrdersService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreatePurchaseRequestDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.branchId) {
        const branch = await tx.branch.findFirst({ where: { id: dto.branchId, companyId } });
        if (!branch) {
          throw new AppException('INVALID_REFERENCE', 'Branch does not belong to this company', 400);
        }
      }
      await resolveActiveVariants(tx, companyId, dto.items.map((item) => item.variantId));

      const requestNumber = await this.docNumbers.next(tx, companyId, 'PR');
      const request = await tx.purchaseRequest.create({
        data: {
          companyId,
          branchId: dto.branchId ?? null,
          requestNumber,
          requestDate: dto.requestDate ? new Date(dto.requestDate) : undefined,
          status: 'draft',
          requestedBy: userId,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
              notes: item.notes ?? null,
            })),
          },
        },
        include: PURCHASE_REQUEST_DETAIL_INCLUDE,
      });
      await this.audit.log({
        companyId,
        userId,
        tableName: 'purchase_requests',
        recordId: request.id,
        action: 'insert',
        newData: { requestNumber, status: 'draft' },
      });
      return request;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.PurchaseRequestWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search ? { requestNumber: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.purchaseRequest.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'purchaseRequest', { requestDate: 'desc' }),
        ...pageParams(pagination),
        include: PURCHASE_REQUEST_LIST_INCLUDE,
      }),
      this.prisma.purchaseRequest.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const request = await this.prisma.purchaseRequest.findFirst({
      where: { id, companyId },
      include: PURCHASE_REQUEST_DETAIL_INCLUDE,
    });
    if (!request) {
      throw new AppException('NOT_FOUND', 'Purchase request not found', 404);
    }
    return request;
  }

  async submit(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'submitted');
  }

  async approve(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'approved');
  }

  async reject(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'rejected');
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  async convert(id: string, companyId: string, dto: ConvertPurchaseRequestDto, userId: string) {
    const order = await this.prisma.$transaction(async (tx) => {
      const request = await tx.purchaseRequest.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!request) {
        throw new AppException('NOT_FOUND', 'Purchase request not found', 404);
      }
      if (request.status !== 'approved') {
        throw new AppException('INVALID_STATE', 'Only approved purchase requests can be converted', 422);
      }

      const existing = await tx.purchaseOrder.findFirst({ where: { requestId: id, companyId } });
      if (existing) {
        throw new AppException('REQUEST_ALREADY_CONVERTED', 'Purchase request has already been converted to a purchase order', 409, {
          purchaseOrderId: existing.id,
          orderNumber: existing.orderNumber,
        });
      }

      return this.purchaseOrdersService.createFromRequest(tx, companyId, request, dto.supplierId, userId);
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'purchase_requests',
      recordId: id,
      action: 'update',
      newData: { convertedToPurchaseOrderId: order.id, orderNumber: order.orderNumber },
    });
    return order;
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const { result, previousStatus } = await this.prisma.$transaction(async (tx) => {
      const request = await tx.purchaseRequest.findFirst({ where: { id, companyId } });
      if (!request) {
        throw new AppException('NOT_FOUND', 'Purchase request not found', 404);
      }
      assertTransition('purchase_request', request.status, target);
      const updated = await tx.purchaseRequest.update({
        where: { id },
        data: { status: target },
        include: PURCHASE_REQUEST_DETAIL_INCLUDE,
      });
      return { result: updated, previousStatus: request.status };
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'purchase_requests',
      recordId: id,
      action: 'update',
      oldData: { status: previousStatus },
      newData: { status: target },
    });
    return result;
  }
}
