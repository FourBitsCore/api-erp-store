import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateBrandDto } from './dto/create-brand.dto';
import { ListBrandsDto } from './dto/list-brands.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { BrandsService } from './brands.service';

@Controller('brands')
export class BrandsController {
  constructor(private readonly brandsService: BrandsService) {}

  @Post()
  @RequirePermissions('products:create')
  async create(@Body() dto: CreateBrandDto, @AuthContext() ctx: AuthContext) {
    return this.brandsService.create(dto, ctx);
  }

  @Get()
  async list(@Query() dto: ListBrandsDto, @AuthContext() ctx: AuthContext) {
    return this.brandsService.list(dto, ctx);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.brandsService.findOne(id, ctx);
  }

  @Patch(':id')
  @RequirePermissions('products:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrandDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.brandsService.update(id, dto, ctx);
  }

  @Delete(':id')
  @RequirePermissions('products:update')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.brandsService.delete(id, ctx);
  }
}
