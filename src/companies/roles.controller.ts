import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';

@Controller('roles')
export class RolesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions('approval_workflows:read')
  async list() {
    return this.prisma.role.findMany({
      select: { id: true, code: true, name: true },
      orderBy: { code: 'asc' },
    });
  }
}
