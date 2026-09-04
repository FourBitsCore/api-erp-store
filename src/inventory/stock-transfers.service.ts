import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { DocNumberService } from '../common/services/doc-number.service';
import { AppException } from '../common/exceptions/app.exception';
import { assertTransition } from '../common/state-machine/state-machine';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from './stock.service';
import { CreateStockTransferDto } from './dto/create-stock-transfer.dto';

const TRANSFER_INCLUDE = {
  fromWarehouse: { select: { id: true, code: true, name: true } },
  toWarehouse: { select: { id: true, code: true, name: true } },
  items: {
    include: {
      variant: { select: { id: true, sku: true, variantName: true, product: { select: { code: true, name: true } } } },
    },
  },
} as const;

@Injectable()
export class StockTransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockService: StockService,
    private readonly docNumbers: DocNumberService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateStockTransferDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.fromWarehouseId === dto.toWarehouseId) {
        throw new AppException('INVALID_REFERENCE', 'Source and destination warehouse must differ', 400);
      }
      const warehouses = await tx.warehouse.findMany({
        where: {
          companyId,
          status: 'active',
          id: { in: [dto.fromWarehouseId, dto.toWarehouseId] },
        },
      });
      if (warehouses.length !== 2) {
        throw new AppException('INVALID_REFERENCE', 'Warehouses must belong to the active company', 400);
      }
      const variants = await tx.productVariant.findMany({
        where: { companyId, status: 'active', id: { in: dto.items.map((item) => item.variantId) } },
      });
      if (variants.length !== new Set(dto.items.map((item) => item.variantId)).size) {
        throw new AppException('INVALID_REFERENCE', 'One or more variants do not belong to the active company', 400);
      }

      const transferNumber = await this.docNumbers.next(tx, companyId, 'TF');
      const transfer = await tx.stockTransfer.create({
        data: {
          companyId,
          transferNumber,
          fromWarehouseId: dto.fromWarehouseId,
          toWarehouseId: dto.toWarehouseId,
          transferDate: dto.transferDate ? new Date(dto.transferDate) : undefined,
          notes: dto.notes,
          status: 'draft',
          createdBy: userId,
          items: {
            create: dto.items.map((item) => ({
              variantId: item.variantId,
              quantity: toDecimal(item.quantity),
            })),
          },
        },
        include: TRANSFER_INCLUDE,
      });

      await this.audit.log({
        companyId,
        userId,
        tableName: 'stock_transfers',
        recordId: transfer.id,
        action: 'insert',
        newData: { transferNumber, status: 'draft' },
      });
      return transfer;
    });
  }

  async list(companyId: string, pagination: PaginationDto, status?: string) {
    const where = { companyId, ...(status ? { status } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockTransfer.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'stockTransfer', { transferNumber: 'desc' }),
        ...pageParams(pagination),
        include: TRANSFER_INCLUDE,
      }),
      this.prisma.stockTransfer.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const transfer = await this.prisma.stockTransfer.findFirst({
      where: { id, companyId },
      include: TRANSFER_INCLUDE,
    });
    if (!transfer) {
      throw new AppException('NOT_FOUND', 'Stock transfer not found', 404);
    }
    return transfer;
  }

  async approve(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'approved');
  }

  async ship(id: string, companyId: string, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id, companyId },
        include: { items: true },
      });
      if (!transfer) {
        throw new AppException('NOT_FOUND', 'Stock transfer not found', 404);
      }
      assertTransition('stock_transfer', transfer.status, 'in_transit');

      await this.stockService.applyMovements(
        tx,
        transfer.items.map((item) => ({
          companyId,
          warehouseId: transfer.fromWarehouseId,
          variantId: item.variantId,
          transactionType: 'transfer_out' as const,
          quantity: item.quantity.toString(),
          referenceType: 'stock_transfer',
          referenceId: transfer.id,
          createdBy: userId,
        })),
      );

      return tx.stockTransfer.update({
        where: { id },
        data: { status: 'in_transit' },
        include: TRANSFER_INCLUDE,
      });
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'stock_transfers',
      recordId: id,
      action: 'update',
      newData: { status: 'in_transit' },
    });
    return result;
  }

  async complete(id: string, companyId: string, userId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id, companyId },
        include: { items: { include: { variant: true } } },
      });
      if (!transfer) {
        throw new AppException('NOT_FOUND', 'Stock transfer not found', 404);
      }
      assertTransition('stock_transfer', transfer.status, 'completed');

      await this.stockService.applyMovements(
        tx,
        transfer.items.map((item) => ({
          companyId,
          warehouseId: transfer.toWarehouseId,
          variantId: item.variantId,
          transactionType: 'transfer_in' as const,
          quantity: item.quantity.toString(),
          unitCost: item.variant.costPrice.toString(),
          referenceType: 'stock_transfer',
          referenceId: transfer.id,
          createdBy: userId,
        })),
      );

      return tx.stockTransfer.update({
        where: { id },
        data: { status: 'completed' },
        include: TRANSFER_INCLUDE,
      });
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'stock_transfers',
      recordId: id,
      action: 'update',
      newData: { status: 'completed' },
    });
    return result;
  }

  async cancel(id: string, companyId: string, userId: string) {
    return this.transition(id, companyId, userId, 'cancelled');
  }

  private async transition(id: string, companyId: string, userId: string, target: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({ where: { id, companyId } });
      if (!transfer) {
        throw new AppException('NOT_FOUND', 'Stock transfer not found', 404);
      }
      assertTransition('stock_transfer', transfer.status, target);
      return tx.stockTransfer.update({
        where: { id },
        data: { status: target },
        include: TRANSFER_INCLUDE,
      });
    });

    await this.audit.log({
      companyId,
      userId,
      tableName: 'stock_transfers',
      recordId: id,
      action: 'update',
      newData: { status: target },
    });
    return result;
  }
}
