import { IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateWorkCenterDto {
  @IsString()
  @MaxLength(50)
  code!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsNumberString()
  hourlyCost?: string;
}
