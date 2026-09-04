import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateExpenseDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @IsString()
  @MaxLength(1000)
  description!: string;

  @IsString()
  amount!: string;
}