import { IsIn, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateCashAccountDto {
  @IsUUID()
  accountId!: string;

  @IsString()
  @MaxLength(50)
  code!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

  @IsIn(['cash', 'bank'])
  accountType: string = 'cash';
}