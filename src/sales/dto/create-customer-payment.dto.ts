import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsMoney } from '../../common/validators/money';

export class CreateCustomerPaymentDto {
  @IsUUID()
  customerId!: string;

  @IsOptional()
  @IsUUID()
  invoiceId?: string;

  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsMoney()
  amount!: string;

  @IsString()
  @MaxLength(30)
  paymentMethod!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string;
}
