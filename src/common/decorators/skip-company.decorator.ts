import { SetMetadata } from '@nestjs/common';

export const SKIP_COMPANY_KEY = 'skipCompany';

export const SkipCompany = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SKIP_COMPANY_KEY, true);
