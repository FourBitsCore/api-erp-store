import { Controller, Get, Query } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { PageMetaDto, PaginationDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions('audit_logs:read')
  async list(
    @AuthContext() ctx: AuthContext,
    @Query() pagination: PaginationDto,
    @Query('tableName') tableName?: string,
    @Query('recordId') recordId?: string,
    @Query('userId') userId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const where = {
      companyId: ctx.companyId,
      ...(tableName ? { tableName } : {}),
      ...(recordId ? { recordId } : {}),
      ...(userId ? { userId } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: buildSafeOrderBy(pagination.sort, 'stockTransaction', { createdAt: 'desc' }),
        ...pageParams(pagination),
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return toPage(items, new PageMetaDto(pagination.page, pagination.limit, total));
  }
}
