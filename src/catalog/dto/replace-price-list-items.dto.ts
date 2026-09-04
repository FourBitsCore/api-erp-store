import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { IsMoney, IsQuantity } from '../../common/validators/money';

export class PriceListItemInputDto {
  @IsUUID()
  variantId!: string;

  @IsMoney()
  price!: string;

  @IsOptional()
  @IsQuantity()
  minQuantity: string = '1';
}

export class ReplacePriceListItemsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PriceListItemInputDto)
  items!: PriceListItemInputDto[];
}
