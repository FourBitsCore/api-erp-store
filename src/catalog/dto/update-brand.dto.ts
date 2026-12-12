import { IsString, MaxLength } from 'class-validator';

export class UpdateBrandDto {
  @IsString()
  @MaxLength(100)
  name!: string;
}
