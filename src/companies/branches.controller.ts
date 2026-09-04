import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { BranchesService } from './branches.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Post()
  @RequirePermissions('branches:create')
  async create(@Body() dto: CreateBranchDto, @AuthContext() ctx: AuthContext) {
    return this.branchesService.create(ctx.companyId, dto, ctx.userId);
  }

  @Get()
  async list(@AuthContext() ctx: AuthContext) {
    return this.branchesService.list(ctx.companyId);
  }

  @Patch(':id')
  @RequirePermissions('branches:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.branchesService.update(id, ctx.companyId, dto, ctx.userId);
  }

  @Post(':id/deactivate')
  @RequirePermissions('branches:update')
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.branchesService.deactivate(id, ctx.companyId, ctx.userId);
  }
}
