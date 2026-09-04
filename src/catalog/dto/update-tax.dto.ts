import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsMoney } from '../../common/validators/money';

export class UpdateTaxDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsMoney()
  rate?: string;

  @IsOptional()
  @IsBoolean()
  isInclusive?: boolean;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string;
}
