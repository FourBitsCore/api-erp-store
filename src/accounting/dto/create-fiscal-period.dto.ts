import { IsDateString, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateFiscalPeriodDto {
  @IsString()
  @MaxLength(30)
  name!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;
}
