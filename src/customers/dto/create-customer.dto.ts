import { IsEmail, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { IsMoney } from '../../common/validators/money';

export class CreateCustomerDto {
  @IsString()
  @Length(1, 50)
  code!: string;

  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  taxNumber?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsMoney()
  creditLimit?: string = '0';
}
