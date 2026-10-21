import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '@common/prisma/prisma.service';
import { IS_PUBLIC_KEY } from './auth.guard';

/**
 * Control-plane guard. A platform administrator must be explicitly marked
 * with User.isPlatformAdmin. Tenant admins cannot set this flag through any
 * tenant-scoped endpoint.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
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
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        status: true,
        isPlatformAdmin: true,
        tenantId: true,
        tenant: { select: { status: true, deletedAt: true } },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Akun platform tidak aktif');
    }
    if (!user.isPlatformAdmin) {
      throw new ForbiddenException('Akses Platform Administrator diperlukan');
    }

    request.isPlatformAdmin = true;
    request.user.isPlatformAdmin = true;
    request.platformUser = user;
    return true;
  }
}

