import { IsEmail, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class CreateBranchDto {
  @IsString()
  @Length(2, 30)
  code!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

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
}
