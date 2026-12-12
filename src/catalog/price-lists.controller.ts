import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CreatePriceListDto } from './dto/create-price-list.dto';
import { ListPriceListsDto } from './dto/list-price-lists.dto';
import { ReplacePriceListItemsDto } from './dto/replace-price-list-items.dto';
import { UpdatePriceListDto } from './dto/update-price-list.dto';
import { PriceListsService } from './price-lists.service';

@Controller('price-lists')
export class PriceListsController {
  constructor(private readonly priceListsService: PriceListsService) {}

  @Post()
  @RequirePermissions('price_lists:create')
  async create(@Body() dto: CreatePriceListDto, @AuthContext() ctx: AuthContext) {
    return this.priceListsService.create(dto, ctx);
  }

  @Get()
  async list(@Query() dto: ListPriceListsDto, @AuthContext() ctx: AuthContext) {
    return this.priceListsService.list(dto, ctx);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.priceListsService.findOne(id, ctx);
  }

  @Patch(':id')
  @RequirePermissions('price_lists:update')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePriceListDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.priceListsService.update(id, dto, ctx);
  }

  @Delete(':id')
  @RequirePermissions('price_lists:update')
  async delete(@Param('id', ParseUUIDPipe) id: string, @AuthContext() ctx: AuthContext) {
    return this.priceListsService.delete(id, ctx);
  }

  @Put(':id/items')
  @RequirePermissions('price_lists:update')
  async replaceItems(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplacePriceListItemsDto,
    @AuthContext() ctx: AuthContext,
  ) {
    return this.priceListsService.replaceItems(id, dto, ctx);
  }
}
