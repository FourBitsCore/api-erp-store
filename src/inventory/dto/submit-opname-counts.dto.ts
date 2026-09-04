import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsUUID, ValidateNested } from 'class-validator';
import { IsQuantity } from '../../common/validators/money';

export class OpnameCountDto {
  @IsUUID()
  variantId!: string;

  @IsQuantity()
  countedQuantity!: string;
}

export class SubmitOpnameCountsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OpnameCountDto)
  items!: OpnameCountDto[];
}
