import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { createHash } from 'crypto';

export interface PlatformAccessLogInput {
  actorId: string;
  actorEmail?: string | null;
  tenantId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  method?: string | null;
  path?: string | null;
  statusCode?: number | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditEntryInput {
  actorId: string;
  actorEmail?: string | null;
  tenantId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface VerifyChainResult {
  valid: boolean;
  total: number;
  firstInvalidAt?: number;
  reason?: string;
}

@Injectable()
export class PlatformAuditService {
  private readonly logger = new Logger(PlatformAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(input: PlatformAccessLogInput): Promise<void> {
    try {
      await this.prisma.platformAccessLog.create({
        data: {
          actorId: input.actorId,
          actorEmail: input.actorEmail ?? null,
          tenantId: input.tenantId ?? null,
          action: input.action,
          resource: input.resource,
          resourceId: input.resourceId ?? null,
          method: input.method ?? null,
          path: input.path ?? null,
          statusCode: input.statusCode ?? null,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          metadata: (input.metadata ?? undefined) as any,
        },
      });
    } catch (error) {
      // Audit must never break a platform request, but it must be visible.
      this.logger.warn(`Gagal menulis platform access log: ${(error as Error).message}`);
    }
  }

  /**
   * Catat entri audit dengan hash chain (tamper-evident).
   * Setiap entri menyimpan hash entri sebelumnya sehingga perubahan data
   * sejarah dapat terdeteksi melalui verifyChain().
   */
  async logEntry(input: AuditEntryInput): Promise<void> {
    try {
      const last = await this.prisma.platformAuditEntry.findFirst({
        orderBy: { sequence: 'desc' },
        select: { sequence: true, hash: true },
      });

      const sequence = (last?.sequence ?? 0) + 1;
      const previousHash = last?.hash ?? 'genesis';
      const createdAt = new Date().toISOString();

      const payload = JSON.stringify({
        sequence,
        previousHash,
        actorId: input.actorId,
        actorEmail: input.actorEmail ?? null,
        tenantId: input.tenantId ?? null,
        action: input.action,
        resource: input.resource,
        resourceId: input.resourceId ?? null,
        metadata: input.metadata ?? null,
        createdAt,
      });

      const hash = createHash('sha256').update(payload).digest('hex');

      await this.prisma.platformAuditEntry.create({
        data: {
          sequence,
          previousHash,
          hash,
          actorId: input.actorId,
          actorEmail: input.actorEmail ?? null,
          tenantId: input.tenantId ?? null,
          action: input.action,
          resource: input.resource,
          resourceId: input.resourceId ?? null,
          metadata: (input.metadata ?? undefined) as any,
          createdAt: new Date(createdAt),
        },
      });
    } catch (error) {
      this.logger.warn(`Gagal menulis platform audit entry: ${(error as Error).message}`);
    }
  }

  async list(options: {
    page?: number;
    limit?: number;
    actorId?: string;
    resource?: string;
    tenantId?: string;
  }) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(200, Math.max(1, options.limit ?? 50));
    const where: any = {};
    if (options.actorId) where.actorId = options.actorId;
    if (options.resource) where.resource = options.resource;
    if (options.tenantId) where.tenantId = options.tenantId;

    const [data, total] = await Promise.all([
      this.prisma.platformAuditEntry.findMany({
        where,
        orderBy: { sequence: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.platformAuditEntry.count({ where }),
    ]);

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async verifyChain(): Promise<VerifyChainResult> {
    const entries = await this.prisma.platformAuditEntry.findMany({
      orderBy: { sequence: 'asc' },
      select: {
        sequence: true,
        previousHash: true,
        hash: true,
        actorId: true,
        actorEmail: true,
        tenantId: true,
        action: true,
        resource: true,
        resourceId: true,
        metadata: true,
        createdAt: true,
      },
    });

    if (entries.length === 0) {
      return { valid: true, total: 0 };
    }

    let expectedPreviousHash = 'genesis';
    let expectedSequence = 1;

    for (const entry of entries) {
      if (entry.sequence !== expectedSequence) {
        return {
          valid: false,
          total: entries.length,
          firstInvalidAt: entry.sequence,
          reason: `Urutan sequence tidak berurutan di sequence ${entry.sequence}`,
        };
      }

      if (entry.previousHash !== expectedPreviousHash) {
        return {
          valid: false,
          total: entries.length,
          firstInvalidAt: entry.sequence,
          reason: `previousHash tidak cocok di sequence ${entry.sequence}`,
        };
      }

      const payload = JSON.stringify({
        sequence: entry.sequence,
        previousHash: entry.previousHash,
        actorId: entry.actorId,
        actorEmail: entry.actorEmail ?? null,
        tenantId: entry.tenantId ?? null,
        action: entry.action,
        resource: entry.resource,
        resourceId: entry.resourceId ?? null,
        metadata: entry.metadata ?? null,
        createdAt: entry.createdAt.toISOString(),
      });

      const expectedHash = createHash('sha256').update(payload).digest('hex');

      if (entry.hash !== expectedHash) {
        return {
          valid: false,
          total: entries.length,
          firstInvalidAt: entry.sequence,
          reason: `Hash tidak cocok di sequence ${entry.sequence}`,
        };
      }

      expectedPreviousHash = entry.hash;
      expectedSequence++;
    }

    return { valid: true, total: entries.length };
  }
}
