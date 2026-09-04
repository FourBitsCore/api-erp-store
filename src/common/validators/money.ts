import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Matches, ValidationOptions } from 'class-validator';
import { Prisma } from '@prisma/client';

export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

export function toDecimal(value: string | number | Prisma.Decimal): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

export function IsMoney(options?: ValidationOptions): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }) => (value === null || value === undefined ? value : String(value))),
    Matches(/^\d{1,16}(\.\d{1,2})?$/, {
      ...options,
      message: 'Value must be a positive decimal with up to 2 decimal places',
    }),
  );
}

export function IsQuantity(options?: ValidationOptions): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }) => (value === null || value === undefined ? value : String(value))),
    Matches(/^\d{1,16}(\.\d{1,3})?$/, {
      ...options,
      message: 'Value must be a positive decimal with up to 3 decimal places',
    }),
  );
}
