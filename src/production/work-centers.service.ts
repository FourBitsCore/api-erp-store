import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { toDecimal } from '../common/validators/money';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorkCenterDto } from './dto/create-work-center.dto';
import { UpdateWorkCenterDto } from './dto/update-work-center.dto';

@Injectable()
export class WorkCentersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(companyId: string, dto: CreateWorkCenterDto, userId: string) {
    const workCenter = await this.prisma.workCenter.create({
      data: {
        companyId,
        code: dto.code,
        name: dto.name,
        hourlyCost: dto.hourlyCost ? toDecimal(dto.hourlyCost) : toDecimal(0),
      },
    });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'work_centers',
      recordId: workCenter.id,
      action: 'insert',
      newData: { code: workCenter.code, name: workCenter.name },
    });
    return workCenter;
  }

  async list(companyId: string, pagination: PaginationDto, status?: string, search?: string) {
    const where: Prisma.WorkCenterWhereInput = {
      companyId,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { code: { contains: search, mode: 'insensitive' as const } },
              { name: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.workCenter.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'workCenter', { code: 'asc' }),
        ...pageParams(pagination),
      }),
      this.prisma.workCenter.count({ where }),
    ]);
    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }

  async findOne(id: string, companyId: string) {
    const workCenter = await this.prisma.workCenter.findFirst({ where: { id, companyId } });
    if (!workCenter) {
      throw new AppException('NOT_FOUND', 'Work center not found', 404);
    }
    return workCenter;
  }

  async update(id: string, companyId: string, dto: UpdateWorkCenterDto, userId: string) {
    const workCenter = await this.findOne(id, companyId);
    if (dto.status && !['active', 'inactive'].includes(dto.status)) {
      throw new AppException('INVALID_STATE', 'Work center status must be active or inactive', 422);
    }
    const data: Prisma.WorkCenterUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.hourlyCost !== undefined) data.hourlyCost = toDecimal(dto.hourlyCost);
    if (dto.status !== undefined) data.status = dto.status;

    const updated = await this.prisma.workCenter.update({ where: { id }, data });
    await this.audit.log({
      companyId,
      userId,
      tableName: 'work_centers',
      recordId: id,
      action: 'update',
      oldData: { name: workCenter.name, status: workCenter.status },
      newData: { name: updated.name, status: updated.status },
    });
    return updated;
  }
}