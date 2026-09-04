import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDecimal, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';

export class BomItemDto {
  @IsUUID()
  materialVariantId!: string;

  @IsDecimal({ decimal_digits: '0,3', force_decimal: false })
  quantity!: string;

  @IsOptional()
  @IsDecimal({ decimal_digits: '0,4', force_decimal: false })
  scrapPercent?: string;
}

export class CreateBillOfMaterialDto {
  @IsUUID()
  finishedVariantId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  version?: string;

  @IsDecimal({ decimal_digits: '0,3', force_decimal: false })
  outputQuantity!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BomItemDto)
  items!: BomItemDto[];
}