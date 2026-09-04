import { IsOptional, IsString, MaxLength } from 'class-validator';
import { SalesLineItemDto } from './sales-line-item.dto';

export class QuotationItemDto extends SalesLineItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
