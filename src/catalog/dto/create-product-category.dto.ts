import { IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class CreateProductCategoryDto {
  @IsString()
  @Length(1, 50)
  code!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;
}
