import { Type } from 'class-transformer';
import { IsArray, ArrayMinSize, IsDateString, IsOptional, IsString, IsUUID, ValidateNested, MaxLength } from 'class-validator';
import { IsQuantity } from '../../common/validators/money';

export class StockTransferItemDto {
  @IsUUID()
  variantId!: string;

  @IsQuantity()
  quantity!: string;

  @IsOptional()
  @IsUUID()
  batchId?: string;
}

export class CreateStockTransferDto {
  @IsUUID()
  fromWarehouseId!: string;

  @IsUUID()
  toWarehouseId!: string;

  @IsOptional()
  @IsDateString()
  transferDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => StockTransferItemDto)
  items!: StockTransferItemDto[];
}
