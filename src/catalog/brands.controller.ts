import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreateBrandDto } from './dto/create-brand.dto';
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
  async list(@AuthContext() ctx: AuthContext) {
    return this.brandsService.list(ctx);
  }
}
