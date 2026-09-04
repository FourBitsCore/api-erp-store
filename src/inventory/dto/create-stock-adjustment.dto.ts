import { IsMoney } from '../../common/validators/money';
import { IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class CreateStockAdjustmentDto {
  @IsUUID()
  warehouseId!: string;

  @IsUUID()
  variantId!: string;

  @IsString()
  @Matches(/^(-)?\d{1,16}(\.\d{1,3})?$/, { message: 'Quantity must be a signed non-zero decimal with up to 3 decimal places' })
  quantity!: string;

  @IsOptional()
  @IsUUID()
  batchId?: string;

  @IsOptional()
  @IsUUID()
  serialId?: string;

  @IsOptional()
  @IsMoney()
  unitCost?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
