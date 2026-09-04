import { IsArray, IsUUID } from 'class-validator';

export class AssignCompaniesDto {
  @IsArray()
  @IsUUID(undefined, { each: true })
  companyIds!: string[];
}
