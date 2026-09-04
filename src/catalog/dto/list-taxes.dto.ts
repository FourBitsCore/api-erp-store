import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class ListTaxesDto extends PaginationDto {
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string;
}
