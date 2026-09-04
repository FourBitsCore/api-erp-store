import { IsOptional, IsUUID } from 'class-validator';

export class UpdateAccountingSettingsDto {
  @IsOptional()
  @IsUUID()
  arAccountId?: string;

  @IsOptional()
  @IsUUID()
  apAccountId?: string;

  @IsOptional()
  @IsUUID()
  revenueAccountId?: string;

  @IsOptional()
  @IsUUID()
  taxAccountId?: string;

  @IsOptional()
  @IsUUID()
  cogsAccountId?: string;

  @IsOptional()
  @IsUUID()
  inventoryAccountId?: string;

  @IsOptional()
  @IsUUID()
  cashAccountId?: string;

  @IsOptional()
  @IsUUID()
  grIrAccountId?: string;
}
