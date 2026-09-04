import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsOptional, IsUUID, ValidateNested } from 'class-validator';

export class StockOpnameItemDto {
  @IsUUID()
  variantId!: string;
}

export class CreateStockOpnameDto {
  @IsUUID()
  warehouseId!: string;

  @IsOptional()
  @IsDateString()
  opnameDate?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => StockOpnameItemDto)
  items!: StockOpnameItemDto[];
}
