import { IsArray, IsEmail, IsOptional, IsString, IsUUID, Length, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class UserRoleAssignmentDto {
  @IsString()
  roleCode!: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;
}

export class CreateUserDto {
  @IsString()
  @Length(3, 80)
  username!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @MaxLength(150)
  fullName!: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  companyIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UserRoleAssignmentDto)
  roles?: UserRoleAssignmentDto[];
}
