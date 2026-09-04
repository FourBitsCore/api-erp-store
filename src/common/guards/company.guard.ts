import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { AUTH_CONTEXT_KEY, AuthContext } from '../decorators/auth-context.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SKIP_COMPANY_KEY } from '../decorators/skip-company.decorator';
import { AppException } from '../exceptions/app.exception';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class CompanyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { userId: string; username: string } | undefined;
    if (!user) {
      return true;
    }

    const skipCompany = this.reflector.getAllAndOverride<boolean>(SKIP_COMPANY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const companyId = request.headers['x-company-id'];
    if (typeof companyId !== 'string' || !UUID_REGEX.test(companyId)) {
      if (skipCompany) {
        const globalRoles = await this.prisma.userRole.findMany({
          where: { userId: user.userId, companyId: null },
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        });
        const roles = globalRoles.map((ur) => ur.role.code);
        const permissions = new Set<string>();
        if (roles.includes('ADMIN')) {
          permissions.add('*');
        }
        for (const ur of globalRoles) {
          for (const rp of ur.role.rolePermissions) {
            permissions.add(rp.permission.code);
          }
        }
        request[AUTH_CONTEXT_KEY] = {
          userId: user.userId,
          username: user.username,
          companyId: '',
          roles,
          permissions: Array.from(permissions),
        } satisfies AuthContext;
        return true;
      }
      throw new AppException('COMPANY_REQUIRED', 'Header X-Company-Id with a valid company id is required', 400);
    }

    const userCompany = await this.prisma.userCompany.findFirst({
      where: { userId: user.userId, companyId },
      include: { company: true },
    });
    if (!userCompany || userCompany.company.status !== 'active') {
      throw new AppException('COMPANY_ACCESS_DENIED', 'You do not have access to this company', 403);
    }

    const userRoles = await this.prisma.userRole.findMany({
      where: {
        userId: user.userId,
        OR: [{ companyId: null }, { companyId }],
      },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
      },
    });

    const roles = userRoles.map((userRole) => userRole.role.code);
    const permissions = new Set<string>();
    if (roles.includes('ADMIN')) {
      permissions.add('*');
    }
    for (const userRole of userRoles) {
      for (const rolePermission of userRole.role.rolePermissions) {
        permissions.add(rolePermission.permission.code);
      }
    }

    const authContext: AuthContext = {
      userId: user.userId,
      username: user.username,
      companyId,
      roles,
      permissions: Array.from(permissions),
    };
    request[AUTH_CONTEXT_KEY] = authContext;
    return true;
  }
}
