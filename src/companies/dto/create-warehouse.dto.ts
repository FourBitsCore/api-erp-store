import { IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class CreateWarehouseDto {
  @IsString()
  @Length(2, 50)
  code!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsString()
  address?: string;
}
