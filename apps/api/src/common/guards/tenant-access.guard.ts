import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '@common/prisma/prisma.service';
import { IS_PUBLIC_KEY } from './auth.guard';

type AccessState = {
  userStatus: string;
  tenantStatus: string;
  isPlatformAdmin: boolean;
  tenantDeleted: boolean;
  exp: number;
};

const CACHE_TTL_MS = 5_000;
const accessCache = new Map<string, AccessState>();

/** Call after suspending/locking a user or tenant so enforcement is immediate. */
export function invalidateAccessCache(userId?: string): void {
  if (userId) accessCache.delete(userId);
  else accessCache.clear();
}

/**
 * Enforces account and tenant lifecycle on every authenticated request.
 * Suspended/expired tenants and inactive/locked users must not retain API
 * access through an already-issued JWT.
 */
@Injectable()
export class TenantAccessGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const userId = request.user?.sub;
    if (!userId) return true; // AuthGuard is authoritative for missing identity.

    const now = Date.now();
    let state = accessCache.get(userId);
    if (!state || state.exp <= now) {
      const user = await this.prisma.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: {
          status: true,
          isPlatformAdmin: true,
          tenant: { select: { status: true, deletedAt: true } },
        },
      });

      if (!user) {
        throw new ForbiddenException('Akun tidak ditemukan atau sudah dinonaktifkan');
      }
      state = {
        userStatus: user.status,
        tenantStatus: user.tenant.status,
        isPlatformAdmin: user.isPlatformAdmin,
        tenantDeleted: Boolean(user.tenant.deletedAt),
        exp: now + CACHE_TTL_MS,
      };
      accessCache.set(userId, state);
    }

    if (state.userStatus !== 'ACTIVE') {
      throw new ForbiddenException('Akun tidak aktif. Hubungi administrator.');
    }

    if (
      !state.isPlatformAdmin &&
      (state.tenantDeleted ||
        state.tenantStatus === 'SUSPENDED' ||
        state.tenantStatus === 'EXPIRED')
    ) {
      throw new ForbiddenException(
        'Langganan atau akses tenant tidak aktif. Hubungi administrator platform.',
      );
    }

    return true;
  }
}
