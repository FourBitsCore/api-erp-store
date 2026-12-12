import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthContext } from '../common/decorators/auth-context.decorator';
import { AppException } from '../common/exceptions/app.exception';
import { PageMetaDto, buildSafeOrderBy, pageParams, toPage } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { toDecimal } from '../common/validators/money';
import { CreatePriceListDto } from './dto/create-price-list.dto';
import { ListPriceListsDto } from './dto/list-price-lists.dto';
import { ReplacePriceListItemsDto } from './dto/replace-price-list-items.dto';
import { UpdatePriceListDto } from './dto/update-price-list.dto';

const PRICE_LIST_DETAIL_INCLUDE = {
  _count: { select: { items: true } },
  currency: true,
} satisfies Prisma.PriceListInclude;

const PRICE_LIST_ITEMS_INCLUDE = {
  items: {
    include: {
      variant: {
        select: {
          id: true,
          sku: true,
          product: { select: { id: true, code: true, name: true } },
        },
      },
    },
    orderBy: [{ variant: { sku: 'asc' } }, { minQuantity: 'asc' }],
  },
  currency: true,
  _count: { select: { items: true } },
} satisfies Prisma.PriceListInclude;

@Injectable()
export class PriceListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreatePriceListDto, ctx: AuthContext) {
    const currency = await this.prisma.currency.findUnique({
      where: { code: dto.currencyCode },
    });
    if (!currency) {
      throw new AppException('INVALID_REFERENCE', 'Currency not found', 400, {
        currencyCode: dto.currencyCode,
      });
    }

    const existing = await this.prisma.priceList.findFirst({
      where: { companyId: ctx.companyId, code: dto.code },
    });
    if (existing) {
      throw new AppException('DUPLICATE', 'Price list with this code already exists', 409, {
        code: dto.code,
      });
    }

    const priceList = await this.prisma.priceList.create({
      data: {
        companyId: ctx.companyId,
        code: dto.code,
        name: dto.name,
        currencyCode: dto.currencyCode,
      },
      include: PRICE_LIST_DETAIL_INCLUDE,
    });
    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'price_lists',
      recordId: priceList.id,
      action: 'insert',
      newData: { code: priceList.code, name: priceList.name },
    });
    return priceList;
  }

  async list(dto: ListPriceListsDto, ctx: AuthContext) {
    const where: Prisma.PriceListWhereInput = {
      companyId: ctx.companyId,
      ...(dto.search
        ? {
            OR: [
              { code: { contains: dto.search, mode: 'insensitive' } },
              { name: { contains: dto.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.priceList.findMany({
        where,
        include: PRICE_LIST_DETAIL_INCLUDE,
        orderBy: buildSafeOrderBy(dto.sort, 'priceList', { code: 'asc' }),
        ...pageParams(dto),
      }),
      this.prisma.priceList.count({ where }),
    ]);

    return toPage(data, new PageMetaDto(dto.page, dto.limit, total));
  }

  async findOne(id: string, ctx: AuthContext) {
    const priceList = await this.prisma.priceList.findFirst({
      where: { id, companyId: ctx.companyId },
      include: PRICE_LIST_ITEMS_INCLUDE,
    });
    if (!priceList) {
      throw new AppException('NOT_FOUND', 'Price list not found', 404);
    }
    return priceList;
  }

  async update(id: string, dto: UpdatePriceListDto, ctx: AuthContext) {
    const priceList = await this.findOne(id, ctx);

    if (dto.currencyCode && dto.currencyCode !== priceList.currencyCode) {
      const currency = await this.prisma.currency.findUnique({
        where: { code: dto.currencyCode },
      });
      if (!currency) {
        throw new AppException('INVALID_REFERENCE', 'Currency not found', 400, {
          currencyCode: dto.currencyCode,
        });
      }
    }

    if (dto.code && dto.code !== priceList.code) {
      const existing = await this.prisma.priceList.findFirst({
        where: { companyId: ctx.companyId, code: dto.code },
      });
      if (existing && existing.id !== id) {
        throw new AppException('DUPLICATE', 'Price list with this code already exists', 409, {
          code: dto.code,
        });
      }
    }

    const updated = await this.prisma.priceList.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        currencyCode: dto.currencyCode,
      },
      include: PRICE_LIST_DETAIL_INCLUDE,
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'price_lists',
      recordId: id,
      action: 'update',
      oldData: { code: priceList.code, name: priceList.name, currencyCode: priceList.currencyCode },
      newData: { code: updated.code, name: updated.name, currencyCode: updated.currencyCode },
    });

    return updated;
  }

  async delete(id: string, ctx: AuthContext) {
    const priceList = await this.findOne(id, ctx);

    await this.prisma.$transaction(async (tx) => {
      await tx.priceListItem.deleteMany({ where: { priceListId: id } });
      await tx.priceList.delete({ where: { id } });
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'price_lists',
      recordId: id,
      action: 'delete',
      oldData: { code: priceList.code, name: priceList.name },
    });

    return { id, deleted: true };
  }

  async replaceItems(id: string, dto: ReplacePriceListItemsDto, ctx: AuthContext) {
    const priceList = await this.prisma.priceList.findFirst({
      where: { id, companyId: ctx.companyId },
    });
    if (!priceList) {
      throw new AppException('NOT_FOUND', 'Price list not found', 404);
    }

    const seen = new Set<string>();
    for (const item of dto.items) {
      const key = `${item.variantId}:${item.minQuantity ?? '1'}`;
      if (seen.has(key)) {
        throw new AppException(
          'DUPLICATE_ITEM',
          'Duplicate variant and minimum quantity in price list items',
          400,
          { variantId: item.variantId, minQuantity: item.minQuantity ?? '1' },
        );
      }
      seen.add(key);
    }

    const existingItems = await this.prisma.priceListItem.count({ where: { priceListId: id } });

    const variantIds = [...new Set(dto.items.map((item) => item.variantId))];
    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: variantIds }, companyId: ctx.companyId, status: 'active' },
      select: { id: true },
    });
    if (variants.length !== variantIds.length) {
      const foundIds = new Set(variants.map((variant) => variant.id));
      throw new AppException(
        'INVALID_REFERENCE',
        'One or more variants do not exist, are inactive, or belong to another company',
        400,
        { variantIds: variantIds.filter((variantId) => !foundIds.has(variantId)) },
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.priceListItem.deleteMany({ where: { priceListId: id } });
      await tx.priceListItem.createMany({
        data: dto.items.map((item) => ({
          priceListId: id,
          variantId: item.variantId,
          price: toDecimal(item.price),
          minQuantity: toDecimal(item.minQuantity ?? '1'),
        })),
      });
    });

    await this.audit.log({
      companyId: ctx.companyId,
      userId: ctx.userId,
      tableName: 'price_list_items',
      recordId: id,
      action: 'update',
      oldData: { itemCount: existingItems },
      newData: { itemCount: dto.items.length },
    });

    return this.findOne(id, ctx);
  }
}
