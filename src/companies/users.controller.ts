import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AssignCompaniesDto } from './dto/assign-companies.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @RequirePermissions('users:create')
  async create(@Body() dto: CreateUserDto, @AuthContext() ctx: AuthContext) {
    return this.usersService.create(dto, ctx.userId, ctx.companyId);
  }

  @Get()
  @RequirePermissions('users:read')
  async list(@AuthContext() ctx: AuthContext) {
    return this.usersService.list(ctx.companyId);
  }

  @Post(':id/companies')
  @RequirePermissions('users:update')
  async assignCompanies(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignCompaniesDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.usersService.assignCompanies(id, dto, ctx.userId, ctx.companyId);
  }

  @Post(':id/roles')
  @RequirePermissions('users:update')
  async assignRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRoleDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.usersService.assignRole(id, dto, ctx.userId, ctx.companyId);
  }
}
