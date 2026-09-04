import { Controller, Get, Ip, Post, Body } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { Public } from '../common/decorators/public.decorator';
import { SkipCompany } from '../common/decorators/skip-company.decorator';
import { AuthContext } from '../common/decorators/auth-context.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  async login(@Body() dto: LoginDto, @Ip() ip?: string) {
    return this.authService.login(dto, ip);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @SkipCompany()
  @Get('me')
  async me(@AuthContext() ctx: AuthContext) {
    const result = await this.authService.me(ctx.userId);
    return {
      ...result,
      activeCompany: ctx.companyId || null,
      roles: ctx.roles,
      permissions: ctx.permissions,
    };
  }
}
