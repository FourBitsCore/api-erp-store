import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsMoney, IsQuantity } from '../../common/validators/money';

export class UpdateProductVariantDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  variantName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  barcode?: string;

  @IsOptional()
  @IsMoney()
  costPrice?: string;

  @IsOptional()
  @IsMoney()
  sellingPrice?: string;

  @IsOptional()
  @IsQuantity()
  weightGram?: string;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string;
}
