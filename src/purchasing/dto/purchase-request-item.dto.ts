import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsQuantity } from '../../common/validators/money';

export class PurchaseRequestItemDto {
  @IsUUID()
  variantId!: string;

  @IsQuantity()
  quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}
