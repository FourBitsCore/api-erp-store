import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const AUTH_CONTEXT_KEY = 'authContext';

export interface AuthContext {
  userId: string;
  username: string;
  companyId: string;
  roles: string[];
  permissions: string[];
}

export const AuthContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const request = ctx.switchToHttp().getRequest();
    return request[AUTH_CONTEXT_KEY];
  },
);
