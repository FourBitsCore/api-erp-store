import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateUnitDto {
  @IsString()
  @MaxLength(20)
  code!: string;

  @IsString()
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  decimalPlaces?: number;
}
