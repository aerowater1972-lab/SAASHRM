import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './auth.guard';
import { AUTHENTICATED_ONLY_KEY } from '@common/decorators/authenticated-only.decorator';
import { PermissionsResolver } from '@common/auth/permissions.resolver';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionsResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const authenticatedOnly = this.reflector.getAllAndOverride<boolean>(
      AUTHENTICATED_ONLY_KEY,
      [context.getHandler(), context.getClass()],
    );

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.sub) {
      throw new ForbiddenException('User not authenticated');
    }

    // Endpoints that are intentionally open to any authenticated user.
    if (authenticatedOnly || !requiredPermissions?.length) {
      if (authenticatedOnly) {
        return true;
      }
      // Fail-closed: an endpoint with neither @Permissions nor
      // @AuthenticatedOnly (nor @Public) is a programming error.
      throw new ForbiddenException(
        'Endpoint requires @Permissions or @AuthenticatedOnly declaration',
      );
    }

    // Authoritative: resolve fresh from role assignments, never trust the
    // (slim, role-only) token payload for authorization decisions.
    const resolved = await this.permissions.resolve(user.sub);
    user.permissions = resolved;

    const hasPermission = requiredPermissions.some((permission) =>
      resolved.includes(permission),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        `Missing required permission: ${requiredPermissions.join(', ')}`,
      );
    }

    return true;
  }
}
