import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { PlatformAuditService } from '@modules/admin/services/platform-audit.service';

/**
 * Records every control-plane request (including reads) into a tamper-evident
 * platform audit entry with hash chain. Tenant requests are not written here.
 */
@Injectable()
export class PlatformAuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: PlatformAuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    if (!request.isPlatformAdmin) return next.handle();

    const startedAt = Date.now();
    const url = String(request.originalUrl ?? request.url ?? '');
    const path = url.split('?')[0];
    const resource = path
      .replace(/^\/api\/v1\//, '')
      .replace(/^admin\/platform\//, '')
      .replace(/^admin\//, '')
      .split('/')
      .filter(Boolean)
      .slice(0, 2)
      .join('/');
    const resourceId =
      request.params?.id ?? request.params?.tenantId ?? request.params?.ticketId ?? null;

    void this.audit.logEntry({
      actorId: request.user?.sub,
      actorEmail: request.user?.email,
      tenantId: request.user?.tenantId,
      action: request.method,
      resource: resource || 'platform',
      resourceId,
      metadata: {
        path,
        method: request.method,
        ipAddress: request.ip ?? request.socket?.remoteAddress ?? null,
        userAgent: request.headers?.['user-agent'] ?? null,
        durationMs: Date.now() - startedAt,
      },
    });

    return next.handle();
  }
}
