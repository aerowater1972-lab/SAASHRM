import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as os from 'os';
import { PrismaService } from '@common/prisma/prisma.service';
import { BillingService } from '@modules/billing/services/billing.service';
import { PlatformAuditService } from './platform-audit.service';

@Injectable()
export class PlatformService {
  private readonly logger = new Logger(PlatformService.name);
  private lastCpuUsage = process.cpuUsage();
  private lastCpuAt = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly audit: PlatformAuditService,
  ) {}

  async getOverview() {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 86_400_000);

    const [
      tenantGroups,
      subscriptionGroups,
      activeUsers,
      overdueInvoices,
      integrationErrors,
      openIncidents,
      openTickets,
      revenue,
    ] = await Promise.all([
      this.prisma.tenant.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.tenantSubscription.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.user.count({ where: { status: 'ACTIVE', lastLoginAt: { gte: dayAgo } } }),
      this.prisma.invoice.findMany({
        where: { status: { in: ['OPEN', 'OVERDUE'] }, dueAt: { lt: now } },
        select: { amount: true },
      }),
      this.prisma.integration.count({ where: { status: 'ERROR' } }),
      this.prisma.platformIncident.count({ where: { status: { in: ['OPEN', 'ACKNOWLEDGED'] } } }),
      this.prisma.supportTicket.count({
        where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] } },
      }),
      this.billing.getRevenueSummary(),
    ]);

    const tenantsByStatus: Record<string, number> = {};
    for (const group of tenantGroups) tenantsByStatus[group.status] = group._count._all;
    const subscriptionsByStatus: Record<string, number> = {};
    for (const group of subscriptionGroups) subscriptionsByStatus[group.status] = group._count._all;

    return {
      generatedAt: now.toISOString(),
      platform: this.processMetrics(),
      tenants: {
        total: Object.values(tenantsByStatus).reduce((sum, n) => sum + n, 0),
        byStatus: tenantsByStatus,
      },
      subscriptions: {
        byStatus: subscriptionsByStatus,
        active: revenue.activeSubscriptions,
        trial: revenue.trialSubscriptions,
        pastDue: revenue.pastDueSubscriptions,
      },
      revenue: {
        mrr: revenue.mrr,
        arr: revenue.arr,
        arpu: revenue.arpu,
        outstandingAmount: revenue.outstandingAmount,
        overdueAmount: revenue.overdueAmount,
        overdueInvoices: revenue.overdueInvoices,
        churnRate: revenue.churnRate,
        paidLast30Amount: revenue.paidLast30Amount,
      },
      operations: {
        activeUsers24h: activeUsers,
        overdueInvoiceCount: overdueInvoices.length,
        overdueInvoiceAmount: this.money(
          overdueInvoices.reduce((sum, invoice) => sum + Number(invoice.amount), 0),
        ),
        integrationErrors,
        openIncidents,
        openSupportTickets: openTickets,
      },
    };
  }

  async getTenantHealth() {
    const tenants = await this.prisma.tenant.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        status: true,
        package: true,
        createdAt: true,
        subscriptions: {
          include: { plan: { select: { code: true, name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        systemHealthSnapshots: {
          orderBy: { snapshotAt: 'desc' },
          take: 1,
        },
        _count: { select: { users: true, employees: true } },
      },
      orderBy: { name: 'asc' },
    });

    return tenants.map((tenant: any) => {
      const sub = tenant.subscriptions?.[0] ?? null;
      const health = tenant.systemHealthSnapshots?.[0] ?? null;
      const memRatio =
        health?.memoryUsedMb && health?.memoryTotalMb
          ? health.memoryUsedMb / health.memoryTotalMb
          : 0;
      let risk: 'OK' | 'WARNING' | 'CRITICAL' = 'OK';
      if (tenant.status === 'SUSPENDED' || tenant.status === 'EXPIRED' || sub?.status === 'PAST_DUE') {
        risk = 'WARNING';
      }
      if ((health?.cpuUsage ?? 0) > 90 || memRatio > 0.9 || sub?.status === 'SUSPENDED') {
        risk = 'CRITICAL';
      }
      return {
        tenantId: tenant.id,
        name: tenant.name,
        status: tenant.status,
        package: tenant.package,
        subscriptionStatus: sub?.status ?? 'NONE',
        plan: sub?.plan ?? null,
        users: tenant._count.users,
        employees: tenant._count.employees,
        risk,
        health,
      };
    });
  }

  async pingHealth(tenantId?: string) {
    const tenants = tenantId
      ? await this.prisma.tenant.findMany({
          where: { id: tenantId, deletedAt: null },
          select: { id: true },
        })
      : await this.prisma.tenant.findMany({
          where: { deletedAt: null },
          select: { id: true },
        });
    if (tenantId && tenants.length === 0) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    const metrics = this.processMetrics();
    const snapshots = [];
    for (const tenant of tenants) {
      const [activeUsers, dbLatency] = await Promise.all([
        this.prisma.user.count({
          where: {
            tenantId: tenant.id,
            status: 'ACTIVE',
            lastLoginAt: { gte: new Date(Date.now() - 86_400_000) },
          },
        }),
        this.measureDbLatency(),
      ]);
      snapshots.push(
        await this.prisma.systemHealthSnapshot.create({
          data: {
            tenantId: tenant.id,
            cpuUsage: metrics.cpuUsagePct,
            memoryUsedMb: metrics.memoryUsedMb,
            memoryTotalMb: metrics.memoryTotalMb,
            diskUsedMb: null,
            diskTotalMb: null,
            uptimeSeconds: Math.floor(process.uptime()),
            activeUsers,
            apiLatencyMs: dbLatency,
            errorRate: 0,
          },
        }),
      );
    }
    return { created: snapshots.length, snapshots };
  }

  async listIncidents(status?: string) {
    return this.prisma.platformIncident.findMany({
      where: status ? { status } : {},
      orderBy: [{ status: 'asc' }, { detectedAt: 'desc' }],
      take: 200,
    });
  }

  async createIncident(data: {
    type: string;
    severity?: string;
    title: string;
    description?: string;
    affectedTenants?: number;
    metadata?: Record<string, unknown>;
  }) {
    if (!data.title?.trim()) throw new BadRequestException('Judul incident wajib diisi');
    return this.prisma.platformIncident.create({
      data: {
        type: data.type || 'HEALTH',
        severity: data.severity || 'MEDIUM',
        title: data.title.trim(),
        description: data.description,
        affectedTenants: data.affectedTenants ?? 0,
        metadata: (data.metadata ?? undefined) as any,
      },
    });
  }

  async updateIncident(
    id: string,
    data: { status?: string; severity?: string; description?: string },
  ) {
    const incident = await this.prisma.platformIncident.findUnique({ where: { id } });
    if (!incident) throw new NotFoundException(`Incident ${id} not found`);
    return this.prisma.platformIncident.update({
      where: { id },
      data: {
        status: data.status,
        severity: data.severity,
        description: data.description,
        acknowledgedAt:
          data.status === 'ACKNOWLEDGED' && !incident.acknowledgedAt ? new Date() : undefined,
        resolvedAt: data.status === 'RESOLVED' ? new Date() : undefined,
      },
    });
  }

  /**
   * Deteksi otomatis yang idempotent: satu incident OPEN per jenis/masalah.
   */
  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'platform-incident-detection' })
  async detectIncidents(): Promise<number> {
    let created = 0;
    const since = new Date(Date.now() - 30 * 60_000);

    const integrationErrors = await this.prisma.integration.findMany({
      where: { status: 'ERROR' },
      select: { tenantId: true, name: true, errorMessage: true },
      take: 100,
    });
    if (integrationErrors.length > 0) {
      created += await this.ensureIncident({
        type: 'INTEGRATION',
        severity: integrationErrors.length >= 5 ? 'HIGH' : 'MEDIUM',
        title: 'Integration failures detected',
        description: `${integrationErrors.length} integrasi tenant berstatus ERROR.`,
        affectedTenants: new Set(integrationErrors.map((i) => i.tenantId)).size,
        metadata: { integrations: integrationErrors.slice(0, 20) },
      });
    }

    const staleHealth = await this.prisma.systemHealthSnapshot.findMany({
      where: { snapshotAt: { gte: since } },
      select: { tenantId: true, cpuUsage: true, memoryUsedMb: true, memoryTotalMb: true },
    });
    const unhealthy = staleHealth.filter(
      (h) =>
        (h.cpuUsage ?? 0) > 90 ||
        (h.memoryTotalMb && h.memoryUsedMb ? h.memoryUsedMb / h.memoryTotalMb > 0.9 : false),
    );
    if (unhealthy.length > 0) {
      created += await this.ensureIncident({
        type: 'HEALTH',
        severity: unhealthy.length >= 3 ? 'HIGH' : 'MEDIUM',
        title: 'Tenant infrastructure health degraded',
        description: `${unhealthy.length} snapshot tenant menunjukkan CPU/memory di atas 90%.`,
        affectedTenants: new Set(unhealthy.map((h) => h.tenantId)).size,
      });
    }

    const overdue = await this.prisma.invoice.findMany({
      where: { status: 'OVERDUE' },
      select: { tenantId: true, amount: true },
      take: 1000,
    });
    if (overdue.length >= 5) {
      created += await this.ensureIncident({
        type: 'BILLING',
        severity: 'MEDIUM',
        title: 'Overdue invoices accumulating',
        description: `${overdue.length} invoice tenant sudah overdue.`,
        affectedTenants: new Set(overdue.map((i) => i.tenantId)).size,
        metadata: { totalAmount: this.money(overdue.reduce((s, i) => s + Number(i.amount), 0)) },
      });
    }

    return created;
  }

  private async ensureIncident(input: {
    type: string;
    severity: string;
    title: string;
    description: string;
    affectedTenants: number;
    metadata?: Record<string, unknown>;
  }): Promise<number> {
    const existing = await this.prisma.platformIncident.findFirst({
      where: { type: input.type, title: input.title, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      select: { id: true },
    });
    if (existing) return 0;
    await this.prisma.platformIncident.create({
      data: {
        ...input,
        metadata: (input.metadata ?? undefined) as any,
      },
    });
    this.logger.warn(`Incident created: [${input.severity}] ${input.title}`);
    return 1;
  }

  async listAccessLogs(options: { page?: number; limit?: number; actorId?: string; resource?: string }) {
    return this.audit.list(options);
  }

  private processMetrics() {
    const now = Date.now();
    const cpu = process.cpuUsage(this.lastCpuUsage);
    const elapsedMs = Math.max(1, now - this.lastCpuAt);
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuAt = now;
    const cpuUsagePct = Math.min(
      100,
      Math.round((((cpu.user + cpu.system) / 1000 / elapsedMs) * 100 + Number.EPSILON) * 100) / 100,
    );
    const memory = process.memoryUsage();
    const cpus = os.cpus().length || 1;
    return {
      nodeVersion: process.version,
      platform: process.platform,
      pid: process.pid,
      uptimeSeconds: Math.floor(process.uptime()),
      cpuCount: cpus,
      loadAverage1m: Math.round((os.loadavg()[0] ?? 0) * 100) / 100,
      cpuUsagePct,
      memoryUsedMb: Math.round((memory.rss / 1024 / 1024) * 100) / 100,
      memoryTotalMb: Math.round((os.totalmem() / 1024 / 1024) * 100) / 100,
      freeMemoryMb: Math.round((os.freemem() / 1024 / 1024) * 100) / 100,
    };
  }

  private async measureDbLatency(): Promise<number> {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return Date.now() - start;
    } catch {
      return -1;
    }
  }

  private money(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }
}
