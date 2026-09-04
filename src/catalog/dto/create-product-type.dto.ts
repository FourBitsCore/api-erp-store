import { IsBoolean, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class CreateProductTypeDto {
  @IsString()
  @Length(1, 50)
  code!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isStockable?: boolean;

  @IsOptional()
  @IsBoolean()
  isService?: boolean;

  @IsOptional()
  @IsBoolean()
  hasVariants?: boolean;

  @IsOptional()
  @IsBoolean()
  hasBom?: boolean;
}
