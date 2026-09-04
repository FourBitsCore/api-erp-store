import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDecimal, IsDateString, IsOptional, IsUUID, ValidateNested } from 'class-validator';

export class ProductionOrderRequestDto {
  @IsUUID()
  bomId!: string;

  @IsUUID()
  warehouseId!: string;

  @IsDecimal({ decimal_digits: '0,3', force_decimal: false })
  quantity!: string;

  @IsOptional()
  @IsDateString()
  plannedDate?: string;
}

export class ConsumeMaterialsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MaterialUsageDto)
  items!: MaterialUsageDto[];
}

export class MaterialUsageDto {
  @IsUUID()
  materialVariantId!: string;

  @IsDecimal({ decimal_digits: '0,3', force_decimal: false })
  usedQuantity!: string;
}