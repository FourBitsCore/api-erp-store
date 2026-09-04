import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from 'class-validator';

export class ApprovalStepDto {
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  minimumApprovals?: number;
}

export class CreateApprovalWorkflowDto {
  @IsString()
  @MaxLength(50)
  documentType!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApprovalStepDto)
  steps!: ApprovalStepDto[];
}