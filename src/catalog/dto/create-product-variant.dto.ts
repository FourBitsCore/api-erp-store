import { IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { IsMoney, IsQuantity } from '../../common/validators/money';

export class CreateProductVariantDto {
  @IsString()
  @Length(1, 100)
  sku!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  barcode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  variantName?: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsMoney()
  costPrice?: string;

  @IsOptional()
  @IsMoney()
  sellingPrice?: string;

  @IsOptional()
  @IsQuantity()
  weightGram?: string;
}
