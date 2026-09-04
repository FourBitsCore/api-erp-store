import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class ListProductsDto extends PaginationDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(['simple', 'variable', 'service', 'raw_material', 'finished_good'])
  productType?: string;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string;
}
