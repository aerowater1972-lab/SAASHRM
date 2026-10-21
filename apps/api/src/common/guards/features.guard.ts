import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '@common/prisma/prisma.service';
import { FEATURES_KEY } from '@common/decorators/features.decorator';

/**
 * Memeriksa apakah paket langganan tenant aktif menyertakan fitur yang
 * dibutuhkan. Digunakan untuk enforce entitlement per paket SaaS
 * (mis. analytics, apiAccess, recruitment) tanpa mengubah controller
 * bisnis yang ada.
 */
@Injectable()
export class FeaturesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeatures = this.reflector.getAllAndOverride<string[]>(
      FEATURES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredFeatures || requiredFeatures.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const tenantId = request.headers['x-tenant-id'] as string | undefined;

    if (!tenantId) {
      throw new ForbiddenException('Header x-tenant-id wajib diisi');
    }

    const subscription = await this.prisma.tenantSubscription.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      include: { plan: { select: { features: true, code: true, name: true } } },
    });

    if (!subscription) {
      throw new ForbiddenException(
        `Tenant ${tenantId} tidak memiliki langganan aktif`,
      );
    }

    const features: Record<string, unknown> =
      (subscription.plan.features as Record<string, unknown>) ?? {};
    const missing = requiredFeatures.filter((f) => !features[f]);

    if (missing.length > 0) {
      throw new ForbiddenException(
        `Fitur tidak tersedia untuk paket ${subscription.plan.code}: ${missing.join(', ')}`,
      );
    }

    return true;
  }
}
