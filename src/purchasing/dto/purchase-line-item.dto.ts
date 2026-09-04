import { IsOptional, IsUUID } from 'class-validator';
import { IsMoney, IsQuantity } from '../../common/validators/money';

export class PurchaseLineItemDto {
  @IsUUID()
  variantId!: string;

  @IsQuantity()
  quantity!: string;

  @IsMoney()
  unitPrice!: string;

  @IsOptional()
  @IsMoney()
  discountAmount?: string;

  @IsOptional()
  @IsUUID()
  taxId?: string;
}
