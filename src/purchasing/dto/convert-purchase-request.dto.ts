import { IsUUID } from 'class-validator';

export class ConvertPurchaseRequestDto {
  @IsUUID()
  supplierId!: string;
}
