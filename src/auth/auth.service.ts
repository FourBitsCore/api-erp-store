import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { AppException } from '../common/exceptions/app.exception';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

export interface JwtPayload {
  sub: string;
  username: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string) {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ username: dto.username }, { email: dto.username }] },
    });
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await argon2.verify(user.passwordHash, dto.password).catch(() => false);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.audit.log({
      userId: user.id,
      tableName: 'users',
      recordId: user.id,
      action: 'login',
      ipAddress: ipAddress ?? null,
    });

    const companies = await this.prisma.userCompany.findMany({
      where: { userId: user.id },
      include: { company: true },
    });

    return {
      accessToken: await this.issueToken(user.id, user.username, 'access'),
      refreshToken: await this.issueToken(user.id, user.username, 'refresh'),
      user: { id: user.id, username: user.username, email: user.email, fullName: user.fullName },
      companies: companies.map((uc) => ({
        id: uc.company.id,
        code: uc.company.code,
        name: uc.company.name,
        isDefault: uc.isDefault,
      })),
    };
  }

  async refresh(refreshToken: string) {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return {
      accessToken: await this.issueToken(user.id, user.username, 'access'),
      refreshToken: await this.issueToken(user.id, user.username, 'refresh'),
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, email: true, fullName: true, lastLoginAt: true },
    });
    if (!user) {
      throw new AppException('NOT_FOUND', 'User not found', 404);
    }
    const companies = await this.prisma.userCompany.findMany({
      where: { userId },
      include: { company: true },
    });
    return {
      user,
      companies: companies.map((uc) => ({
        id: uc.company.id,
        code: uc.company.code,
        name: uc.company.name,
        isDefault: uc.isDefault,
      })),
    };
  }

  private async issueToken(userId: string, username: string, kind: 'access' | 'refresh') {
    const secret = this.config.getOrThrow<string>(
      kind === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET',
    );
    const expiresIn = this.config.get<string>(
      kind === 'access' ? 'JWT_ACCESS_EXPIRES' : 'JWT_REFRESH_EXPIRES',
    ) ?? (kind === 'access' ? '15m' : '7d');

    return this.jwtService.signAsync<JwtPayload>(
      { sub: userId, username },
      { secret, expiresIn: expiresIn as NonNullable<JwtSignOptions['expiresIn']> },
    );
  }
}
