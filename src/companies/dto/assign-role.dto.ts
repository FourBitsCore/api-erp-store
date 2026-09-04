import { IsOptional, IsString, IsUUID } from 'class-validator';

export class AssignRoleDto {
  @IsString()
  roleCode!: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;
}
