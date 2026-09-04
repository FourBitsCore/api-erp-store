import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_CONTEXT_KEY, AuthContext } from '../decorators/auth-context.decorator';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authContext: AuthContext | undefined = request[AUTH_CONTEXT_KEY];
    if (!authContext) {
      return false;
    }
    if (authContext.permissions.includes('*')) {
      return true;
    }
    return required.some((permission) => authContext.permissions.includes(permission));
  }
}
