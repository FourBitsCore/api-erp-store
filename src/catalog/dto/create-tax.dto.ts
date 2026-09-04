import { IsBoolean, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { IsMoney } from '../../common/validators/money';

export class CreateTaxDto {
  @IsString()
  @Length(1, 30)
  code!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsMoney()
  rate!: string;

  @IsOptional()
  @IsBoolean()
  isInclusive?: boolean;
}
