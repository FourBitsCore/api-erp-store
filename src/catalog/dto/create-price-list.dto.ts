import { IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreatePriceListDto {
  @IsString()
  @Length(1, 50)
  code!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currencyCode!: string;
}
