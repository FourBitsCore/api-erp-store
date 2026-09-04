import { IsMoney } from '../../common/validators/money';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class JournalLineDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @IsMoney()
  debit?: string;

  @IsOptional()
  @IsMoney()
  credit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;
}
