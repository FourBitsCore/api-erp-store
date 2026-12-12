import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { AssignCompaniesDto } from './dto/assign-companies.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateUserDto, actorId: string, actorCompanyId: string) {
    const roleCodes = (dto.roles ?? []).map((role) => role.roleCode);
    if (roleCodes.length > 0) {
      const roles = await this.prisma.role.findMany({ where: { code: { in: roleCodes } } });
      if (roles.length !== new Set(roleCodes).size) {
        throw new AppException('INVALID_REFERENCE', 'One or more role codes do not exist', 400);
      }
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        userCompanies: {
          create: (dto.companyIds ?? []).map((companyId) => ({ companyId })),
        },
        userRoles: {
          create: (dto.roles ?? []).map((role) => ({
            role: { connect: { code: role.roleCode } },
            company: role.companyId ? { connect: { id: role.companyId } } : undefined,
          })),
        },
      },
      select: { id: true, username: true, email: true, fullName: true, status: true },
    });

    await this.audit.log({
      companyId: actorCompanyId,
      userId: actorId,
      tableName: 'users',
      recordId: user.id,
      action: 'insert',
      newData: { username: user.username, email: user.email },
    });
    return user;
  }

  async list(companyId: string) {
    const memberships = await this.prisma.userCompany.findMany({
      where: { companyId },
      include: {
        user: {
          select: { id: true, username: true, email: true, fullName: true, status: true, lastLoginAt: true },
        },
      },
    });
    return memberships.map((membership) => membership.user);
  }

  async assignCompanies(userId: string, dto: AssignCompaniesDto, actorId: string, actorCompanyId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppException('NOT_FOUND', 'User not found', 404);
    }
    await this.prisma.userCompany.createMany({
      data: dto.companyIds.map((companyId) => ({ userId, companyId })),
      skipDuplicates: true,
    });
    await this.audit.log({
      companyId: actorCompanyId,
      userId: actorId,
      tableName: 'user_companies',
      recordId: userId,
      action: 'insert',
      newData: { companyIds: dto.companyIds },
    });
    return { userId, companyIds: dto.companyIds };
  }

  async assignRole(userId: string, dto: AssignRoleDto, actorId: string, actorCompanyId: string) {
    const role = await this.prisma.role.findUnique({ where: { code: dto.roleCode } });
    if (!role) {
      throw new AppException('INVALID_REFERENCE', 'Role code does not exist', 400);
    }
    const companyId = dto.companyId ?? null;
    if (companyId) {
      const exists = await this.prisma.userCompany.findFirst({
        where: { userId, companyId },
      });
      if (!exists) {
        throw new AppException('INVALID_REFERENCE', 'User is not a member of this company', 400);
      }
    }

    const existing = await this.prisma.userRole.findFirst({
      where: { userId, roleId: role.id, companyId },
    });
    if (!existing) {
      await this.prisma.userRole.create({ data: { userId, roleId: role.id, companyId } });
    }

    await this.audit.log({
      companyId: actorCompanyId,
      userId: actorId,
      tableName: 'user_roles',
      recordId: userId,
      action: 'insert',
      newData: { roleCode: dto.roleCode, companyId },
    });
    return { userId, roleCode: dto.roleCode, companyId };
  }
}
