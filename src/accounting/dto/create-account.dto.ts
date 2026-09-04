import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense', 'cost_of_goods_sold'];

export class CreateAccountDto {
  @IsString()
  @MaxLength(30)
  accountCode!: string;

  @IsString()
  @MaxLength(150)
  accountName!: string;

  @IsIn(ACCOUNT_TYPES)
  accountType!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsBoolean()
  isHeader?: boolean;
}
