import { IsOptional, IsUUID } from 'class-validator';
import { IsMoney, IsQuantity } from '../../common/validators/money';

export class GoodsReceiptItemDto {
  @IsUUID()
  variantId!: string;

  @IsQuantity()
  quantity!: string;

  @IsMoney()
  unitCost!: string;

  @IsOptional()
  @IsUUID()
  batchId?: string;

  @IsOptional()
  @IsUUID()
  serialId?: string;
}
