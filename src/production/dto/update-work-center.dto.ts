import { IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateWorkCenterDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsNumberString()
  hourlyCost?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  status?: string;
}