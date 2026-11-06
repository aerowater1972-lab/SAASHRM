import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma/prisma.service';
import { NotificationService } from '@modules/shared/notification/notification.service';
import { MailService } from '@modules/integrations/services/mail.service';
import { PdfInvoiceService } from './pdf-invoice.service';
import { invalidateAccessCache } from '@common/guards/tenant-access.guard';
import {
  AssignSubscriptionDto,
  ChangeSubscriptionStatusDto,
  CreateInvoiceDto,
  CreatePlanDto,
  InvoiceItemDto,
  UpdateInvoiceDto,
  UpdatePlanDto,
  BulkUpdateSubscriptionStatusDto,
} from '../dto/billing.dto';

/** Masa tenggang (hari) sebelum tenant menunggak dibekukan otomatis. */
export const BILLING_GRACE_DAYS = 7;

/** Kode paket yang bisa dipetakan ke enum Tenant.package. */
const MAPPABLE_PACKAGES = ['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'];

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly mail: MailService,
    private readonly pdfInvoice: PdfInvoiceService,
  ) {}

  // ====================== PLANS ======================

  async listPlans(includeInactive = false) {
    return this.prisma.subscriptionPlan.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { priceMonthly: 'asc' },
    });
  }

  async getPlan(id: string) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    return plan;
  }

  async createPlan(dto: CreatePlanDto) {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException(`Plan code "${dto.code}" already exists`);
    }
    return this.prisma.subscriptionPlan.create({
      data: {
        code: dto.code,
        name: dto.name,
        priceMonthly: dto.priceMonthly,
        priceAnnual: dto.priceAnnual,
        maxEmployees: dto.maxEmployees,
        maxStorageMb: dto.maxStorageMb,
        features: (dto.features ?? {}) as any,
      },
    });
  }

  async updatePlan(id: string, dto: UpdatePlanDto) {
    await this.getPlan(id);
    return this.prisma.subscriptionPlan.update({
      where: { id },
      data: {
        name: dto.name,
        priceMonthly: dto.priceMonthly,
        priceAnnual: dto.priceAnnual,
        maxEmployees: dto.maxEmployees,
        maxStorageMb: dto.maxStorageMb,
        features: dto.features as any,
        isActive: dto.isActive,
      },
    });
  }

  // ====================== SUBSCRIPTIONS ======================

  async listSubscriptions(status?: string) {
    return this.prisma.tenantSubscription.findMany({
      where: status ? { status: status as any } : {},
      include: { tenant: true, plan: true },
      orderBy: { updatedAt: 'desc' },
    });
  }
async bulkChangeSubscriptionStatus(dto: BulkUpdateSubscriptionStatusDto) {
    const { subscriptionIds, status } = dto;

    // Validate that subscriptionIds is not empty
    if (!subscriptionIds || subscriptionIds.length === 0) {
      throw new BadRequestException('Subscription IDs are required');
    }

    // Validate status is one of the allowed values
    const validStatuses = ['ACTIVE', 'SUSPENDED', 'CANCELLED', 'PAST_DUE'];
    if (!validStatuses.includes(status)) {
      throw new BadRequestException(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    // Check if all subscriptions exist
    const existingSubscriptions = await this.prisma.tenantSubscription.findMany({
      where: { id: { in: subscriptionIds } },
      select: { id: true, status: true, tenantId: true },
    });

    if (existingSubscriptions.length !== subscriptionIds.length) {
      const existingIds = existingSubscriptions.map((s) => s.id);
      const missingIds = subscriptionIds.filter((id) => !existingIds.includes(id));
      throw new NotFoundException(`Subscriptions not found: ${missingIds.join(', ')}`);
    }

    // Batch update all subscriptions
    const updatePromises = existingSubscriptions.map((subscription) =>
      this.prisma.tenantSubscription.update({
        where: { id: subscription.id },
        data: { status },
      }),
    );

    await Promise.all(updatePromises);

    return {
      success: true,
      updatedCount: existingSubscriptions.length,
      status,
    };
  }

  async getSubscriptionByTenant(tenantId: string) {
    return this.prisma.tenantSubscription.findFirst({
      where: { tenantId },
      include: { plan: true, tenant: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Pasang langganan untuk tenant. Bila tenant sudah punya langganan aktif,
   * langganan lama dibatalkan (CANCELLED) agar riwayat tetap audit-able.
   * Invoice periode pertama diterbitkan secara atomik.
   */
  async assignSubscription(tenantId: string, dto: AssignSubscriptionDto) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
    });
    if (!tenant) throw new NotFoundException(`Tenant ${tenantId} not found`);

    const plan = await this.getPlan(dto.planId);
    if (!plan.isActive) {
      throw new BadRequestException(`Plan "${plan.code}" is not active`);
    }

    const trialDays = dto.trialDays ?? 0;
    const now = new Date();
    const periodStart = new Date(now);
    const periodEnd = this.addCycle(now, dto.billingCycle ?? 'MONTHLY', trialDays);

    return this.prisma.$transaction(async (tx) => {
      const active = await tx.tenantSubscription.findFirst({
        where: {
          tenantId,
          status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] },
        },
      });
      if (active) {
        await tx.tenantSubscription.update({
          where: { id: active.id },
          data: {
            status: 'CANCELLED',
            cancelAt: now,
            cancelReason: 'Digantikan oleh langganan baru',
          },
        });
      }

      const sub = await tx.tenantSubscription.create({
        data: {
          tenantId,
          planId: dto.planId,
          status: trialDays > 0 ? 'TRIAL' : 'ACTIVE',
          billingCycle: dto.billingCycle ?? 'MONTHLY',
          trialEndsAt: trialDays > 0 ? periodEnd : null,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          gracePeriodDays: Number((plan.features as any)?.gracePeriodDays ?? BILLING_GRACE_DAYS),
        },
        include: { plan: true },
      });

      if (MAPPABLE_PACKAGES.includes(plan.code)) {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { package: plan.code as any },
        });
      }
      await tx.tenant.update({
        where: { id: tenantId },
        data: { status: trialDays > 0 ? 'TRIAL' : 'ACTIVE' },
      });

      let invoice = null as Awaited<ReturnType<BillingService['issueInvoiceInTx']>>;
      if (dto.issueInvoice !== false && trialDays <= 0) {
        invoice = await this.issueInvoiceInTx(tx, sub, {
          periodStart,
          periodEnd,
          notes: `Invoice pertama paket ${plan.name}`,
        });
      }

      return { ...sub, invoice };
    });
  }

  async changeSubscriptionStatus(id: string, dto: ChangeSubscriptionStatusDto) {
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { id },
      include: { plan: true },
    });
    if (!sub) throw new NotFoundException(`Subscription ${id} not found`);

    if ((dto.status === 'SUSPENDED' || dto.status === 'CANCELLED') && !dto.reason) {
      throw new BadRequestException('Alasan wajib diisi untuk SUSPENDED/CANCELLED');
    }

    const now = new Date();
    const data: Prisma.TenantSubscriptionUpdateInput = { status: dto.status };
    if (dto.status === 'CANCELLED') {
      data.cancelAt = now;
      data.cancelReason = dto.reason;
    }
    if (dto.status === 'SUSPENDED') {
      data.suspendedReason = dto.reason;
    }
    if (dto.status === 'ACTIVE') {
      const needsNewPeriod =
        sub.currentPeriodEnd < now ||
        sub.status === 'PAST_DUE' ||
        sub.status === 'SUSPENDED' ||
        sub.status === 'TRIAL';
      if (needsNewPeriod) {
        data.currentPeriodStart = now;
        data.currentPeriodEnd = this.addCycle(now, sub.billingCycle);
      }
      data.trialEndsAt = null;
      data.cancelAt = null;
      data.cancelReason = null;
      data.suspendedReason = null;
    }

    const updated = await this.prisma.tenantSubscription.update({
      where: { id },
      data,
      include: { plan: true },
    });

    const tenantStatus =
      dto.status === 'SUSPENDED' || dto.status === 'CANCELLED'
        ? 'SUSPENDED'
        : dto.status === 'TRIAL'
          ? 'TRIAL'
          : 'ACTIVE';
    await this.prisma.tenant.update({
      where: { id: sub.tenantId },
      data: { status: tenantStatus },
    });
    invalidateAccessCache();

    if (dto.status === 'ACTIVE' && sub.status !== 'ACTIVE') {
      void this.notifyTenantAdmins(
        sub.tenantId,
        'Langganan diaktifkan',
        `Langganan paket ${sub.plan.name} telah diaktifkan kembali.`,
        '/admin/platform/subscriptions',
        'billing.subscription.activated',
      );
    }

    return updated;
  }

  // ====================== INVOICES ======================

  async listInvoices(tenantId?: string, status?: string, page = 1, limit = 50) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(200, Math.max(1, limit));
    const where: Prisma.InvoiceWhereInput = {
      ...(tenantId ? { tenantId } : {}),
      ...(status ? { status: status as any } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: {
          tenant: { select: { id: true, name: true } },
          subscription: { include: { plan: { select: { id: true, code: true, name: true } } } },
          items: true,
        },
        orderBy: { dueAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return { data, meta: { total, page: safePage, limit: safeLimit, totalPages: Math.ceil(total / safeLimit) } };
  }

  async getInvoice(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        tenant: { select: { id: true, name: true } },
        subscription: { include: { plan: true } },
        items: true,
      },
    });
    if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);
    return invoice;
  }

  async createInvoice(dto: CreateInvoiceDto) {
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { id: dto.subscriptionId },
      include: { plan: true, tenant: { select: { id: true, name: true } } },
    });
    if (!sub) {
      throw new NotFoundException(`Subscription ${dto.subscriptionId} not found`);
    }

    const items = this.normalizeItems(dto);
    const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
    if (subtotal <= 0) {
      throw new BadRequestException('Invoice harus memiliki nilai lebih dari 0');
    }
    const taxRate = dto.taxRate ?? 0;
    const taxAmount = this.roundMoney(subtotal * (taxRate / 100));
    const total = this.roundMoney(subtotal + taxAmount);

    const invoice = await this.prisma.$transaction(async (tx) => {
      const number = await this.nextInvoiceNumber(tx);
      const created = await tx.invoice.create({
        data: {
          tenantId: sub.tenantId,
          subscriptionId: sub.id,
          number,
          amount: total,
          subtotal,
          taxRate,
          taxAmount,
          currency: dto.currency ?? 'IDR',
          notes: dto.notes,
          periodStart: dto.periodStart ? new Date(dto.periodStart) : null,
          periodEnd: dto.periodEnd ? new Date(dto.periodEnd) : null,
          status: 'OPEN',
          dueAt: new Date(dto.dueAt),
          items: {
            create: items.map((item) => ({
              description: item.description,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              amount: item.amount,
            })),
          },
        },
        include: { items: true },
      });
      await tx.tenantSubscription.update({
        where: { id: sub.id },
        data: { lastInvoiceAt: new Date() },
      });
      return created;
    });

    void this.sendInvoiceEmail(invoice.id, sub.tenantId, sub.tenant.name, sub.plan.name);
    return invoice;
  }

  async updateInvoice(id: string, dto: UpdateInvoiceDto) {
    const inv = await this.prisma.invoice.findUnique({
      where: { id },
      include: { subscription: { include: { plan: true } }, tenant: { select: { name: true } } },
    });
    if (!inv) throw new NotFoundException(`Invoice ${id} not found`);
    if (dto.status === 'PAID' && !dto.paymentRef) {
      throw new BadRequestException('paymentRef wajib diisi saat menandai invoice PAID');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.update({
        where: { id },
        data: {
          status: dto.status,
          paymentRef: dto.paymentRef,
          notes: dto.notes ?? inv.notes,
          paidAt: dto.status === 'PAID' ? inv.paidAt ?? new Date() : dto.status === 'VOID' ? null : inv.paidAt,
        },
        include: { items: true },
      });

      if (dto.status === 'PAID') {
        const sub = inv.subscription;
        const now = new Date();
        let periodStart = sub.currentPeriodStart;
        let periodEnd = sub.currentPeriodEnd;

        if (inv.periodEnd && inv.periodEnd > periodEnd) {
          periodStart = inv.periodStart ?? periodStart;
          periodEnd = inv.periodEnd;
        } else if (sub.status === 'PAST_DUE' || sub.status === 'SUSPENDED') {
          periodStart = now;
          periodEnd = this.addCycle(now, sub.billingCycle);
        }

        await tx.tenantSubscription.update({
          where: { id: sub.id },
          data: {
            status: 'ACTIVE',
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            trialEndsAt: null,
            suspendedReason: null,
            cancelAt: null,
            lastDunningAt: null,
          },
        });
        await tx.tenant.update({
          where: { id: sub.tenantId },
          data: { status: 'ACTIVE' },
        });
        invalidateAccessCache();
        void this.notifyTenantAdmins(
          sub.tenantId,
          'Pembayaran diterima',
          `Invoice ${inv.number} sebesar ${this.formatMoney(inv.amount, inv.currency)} telah dibayar.`,
          '/admin/platform/invoices',
          'billing.invoice.paid',
        );
      }

      if (dto.status === 'OVERDUE') {
        void this.notifyTenantAdmins(
          inv.tenantId,
          'Invoice jatuh tempo',
          `Invoice ${inv.number} sudah melewati jatuh tempo. Segera lakukan pembayaran.`,
          '/admin/platform/invoices',
          'billing.invoice.overdue',
        );
      }

      return invoice;
    });

    invalidateAccessCache();
    return updated;
  }

  private normalizeItems(dto: CreateInvoiceDto): Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }> {
    if (dto.items?.length) {
      return dto.items.map((item) => {
        const quantity = Number(item.quantity ?? 1);
        const unitPrice = Number(item.unitPrice);
        return {
          description: item.description,
          quantity,
          unitPrice,
          amount: this.roundMoney(quantity * unitPrice),
        };
      });
    }
    if (dto.amount === undefined) {
      throw new BadRequestException('Isi amount atau items untuk membuat invoice');
    }
    return [
      {
        description: dto.notes ?? 'Tagihan langganan',
        quantity: 1,
        unitPrice: Number(dto.amount),
        amount: this.roundMoney(Number(dto.amount)),
      },
    ];
  }

  private async issueInvoiceInTx(
    tx: Prisma.TransactionClient,
    sub: {
      id: string;
      tenantId: string;
      billingCycle: string;
      planId: string;
      plan: { code: string; name: string; priceMonthly: any; priceAnnual: any; features: any };
    },
    options: { periodStart: Date; periodEnd: Date; notes?: string },
  ) {
    const price = Number(
      sub.billingCycle === 'ANNUAL' ? sub.plan.priceAnnual : sub.plan.priceMonthly,
    );
    if (price <= 0) return null;

    const taxRate = Number((sub.plan.features as any)?.taxRate ?? 0);
    const subtotal = this.roundMoney(price);
    const taxAmount = this.roundMoney(subtotal * (taxRate / 100));
    const total = this.roundMoney(subtotal + taxAmount);
    const number = await this.nextInvoiceNumber(tx);
    const dueAt = options.periodStart > new Date() ? options.periodStart : new Date(Date.now() + 7 * 86_400_000);

    const invoice = await tx.invoice.create({
      data: {
        tenantId: sub.tenantId,
        subscriptionId: sub.id,
        number,
        amount: total,
        subtotal,
        taxRate,
        taxAmount,
        currency: 'IDR',
        notes: options.notes,
        periodStart: options.periodStart,
        periodEnd: options.periodEnd,
        status: 'OPEN',
        dueAt,
        items: {
          create: [
            {
              description: `${sub.plan.name} (${sub.billingCycle}) ${this.formatDate(options.periodStart)} - ${this.formatDate(options.periodEnd)}`,
              quantity: 1,
              unitPrice: subtotal,
              amount: subtotal,
            },
          ],
        },
      },
      include: { items: true },
    });

    await tx.tenantSubscription.update({
      where: { id: sub.id },
      data: { lastInvoiceAt: new Date() },
    });
    return invoice;
  }

  private async nextInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getFullYear();
    const counter = await tx.invoiceSequence.upsert({
      where: { year },
      create: { year, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });
    return `INV/${year}/${String(counter.lastNumber).padStart(4, '0')}`;
  }

  // ====================== USAGE METERING ======================

  /**
   * Hitung penggunaan tenant: jumlah karyawan aktif + storage berkas.
   */
  async captureUsage(tenantId: string, date = new Date()) {
    const day = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );

    const [activeEmployees, storageMb] = await Promise.all([
      this.prisma.employee.count({
        where: { tenantId, status: 'ACTIVE', deletedAt: null },
      }),
      this.computeStorageMb(tenantId),
    ]);

    return this.prisma.tenantUsageSnapshot.upsert({
      where: { tenantId_date: { tenantId, date: day } },
      create: { tenantId, date: day, activeEmployees, storageMb },
      update: { activeEmployees, storageMb },
    });
  }

  private async computeStorageMb(tenantId: string): Promise<number> {
    const [empDocs, receipts] = await Promise.all([
      this.prisma.employeeDocument.findMany({
        where: { employee: { tenantId } },
        select: { fileSize: true },
      }),
      this.prisma.receiptAttachment.findMany({
        where: { claim: { tenantId } },
        select: { fileSize: true },
      }),
    ]);
    const bytes =
      empDocs.reduce((sum, doc) => sum + (doc.fileSize ?? 0), 0) +
      receipts.reduce((sum, receipt) => sum + (receipt.fileSize ?? 0), 0);
    return Math.round((bytes / (1024 * 1024)) * 100) / 100;
  }

  /** Metering harian seluruh tenant. */
  @Cron(CronExpression.EVERY_DAY_AT_2AM, { name: 'billing-usage-metering' })
  async captureAllUsage(): Promise<number> {
    const tenants = await this.prisma.tenant.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });
    let ok = 0;
    for (const tenant of tenants) {
      try {
        await this.captureUsage(tenant.id);
        ok++;
      } catch (error) {
        this.logger.warn(`Usage metering gagal untuk tenant ${tenant.id}: ${(error as Error).message}`);
      }
    }
    return ok;
  }

  async getUsage(tenantId: string, days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    return this.prisma.tenantUsageSnapshot.findMany({
      where: { tenantId, date: { gte: since } },
      orderBy: { date: 'desc' },
    });
  }

  // ====================== ENFORCEMENT / QUOTA ======================

  /**
   * Status langganan efektif untuk tenant, dengan masa tenggang.
   * Trial/period yang lewat menjadi PAST_DUE, lalu SUSPENDED setelah grace.
   */
  async getEffectiveSubscription(tenantId: string) {
    const sub = await this.prisma.tenantSubscription.findFirst({
      where: { tenantId, status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] } },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) {
      const latest = await this.prisma.tenantSubscription.findFirst({
        where: { tenantId, status: { in: ['SUSPENDED', 'CANCELLED'] } },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      });
      return latest;
    }

    let status = sub.status;
    const graceDays = sub.gracePeriodDays ?? BILLING_GRACE_DAYS;
    const dueDate = sub.status === 'TRIAL' ? sub.trialEndsAt ?? sub.currentPeriodEnd : sub.currentPeriodEnd;

    if ((status === 'TRIAL' || status === 'ACTIVE') && dueDate < new Date()) {
      status = 'PAST_DUE';
    }
    if (status === 'PAST_DUE' && this.daysOverdue(dueDate) > graceDays) {
      status = 'SUSPENDED';
    }

    return { ...sub, status, graceDays, daysOverdue: this.daysOverdue(dueDate) };
  }

  private daysOverdue(due: Date): number {
    const diff = Date.now() - due.getTime();
    return diff <= 0 ? 0 : Math.floor(diff / 86_400_000);
  }

  async isBillingManaged(tenantId: string): Promise<boolean> {
    const count = await this.prisma.tenantSubscription.count({ where: { tenantId } });
    return count > 0;
  }

  async getEntitlements(tenantId: string) {
    const sub = await this.getEffectiveSubscription(tenantId);
    if (!sub) {
      return { managed: await this.isBillingManaged(tenantId), status: 'NONE', features: {} };
    }
    return {
      managed: true,
      status: sub.status,
      planCode: sub.plan.code,
      planName: sub.plan.name,
      maxEmployees: sub.plan.maxEmployees,
      maxStorageMb: sub.plan.maxStorageMb,
      features: (sub.plan.features as Record<string, unknown> | null) ?? {},
      daysOverdue: (sub as any).daysOverdue ?? 0,
    };
  }

  async assertFeature(tenantId: string, feature: string): Promise<void> {
    if (!(await this.isBillingManaged(tenantId))) return;
    const sub = await this.getEffectiveSubscription(tenantId);
    if (!sub) return;
    if (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED') {
      throw new ForbiddenException(`Langganan tenant dalam status ${sub.status} - akses dibekukan`);
    }
    const features = (sub.plan.features as Record<string, unknown> | null) ?? {};
    if (features[feature] === false || features[feature] === 'false') {
      throw new ForbiddenException(
        `Fitur "${feature}" tidak termasuk dalam paket ${sub.plan.code}. Upgrade paket untuk mengaktifkan.`,
      );
    }
  }

  async assertEmployeeQuota(tenantId: string): Promise<void> {
    if (!(await this.isBillingManaged(tenantId))) {
      this.logger.warn(
        `Tenant ${tenantId} tidak memiliki langganan - enforcement dilewati (grandfathered)`,
      );
      return;
    }
    const sub = await this.getEffectiveSubscription(tenantId);
    if (!sub) {
      throw new ForbiddenException(
        'Tenant belum memiliki langganan aktif - hubungi administrator platform',
      );
    }
    if (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED') {
      throw new ForbiddenException(`Langganan tenant dalam status ${sub.status} - akses dibekukan`);
    }
    const limit = sub.plan.maxEmployees;
    if (limit > 0) {
      const headcount = await this.prisma.employee.count({
        where: { tenantId, deletedAt: null, status: { not: 'INACTIVE' } },
      });
      if (headcount >= limit) {
        throw new ForbiddenException(
          `Kuota karyawan paket ${sub.plan.code} tercapai (${limit}). Upgrade paket untuk menambah karyawan`,
        );
      }
    }
  }

  async assertStorageQuota(tenantId: string, incomingBytes = 0): Promise<void> {
    if (!(await this.isBillingManaged(tenantId))) return;
    const sub = await this.getEffectiveSubscription(tenantId);
    if (!sub) {
      throw new ForbiddenException(
        'Tenant belum memiliki langganan aktif - hubungi administrator platform',
      );
    }
    if (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED') {
      throw new ForbiddenException(`Langganan tenant dalam status ${sub.status} - akses dibekukan`);
    }
    const limitMb = sub.plan.maxStorageMb;
    if (limitMb <= 0) return;

    const usedMb = await this.computeStorageMb(tenantId);
    const incomingMb = incomingBytes / (1024 * 1024);
    if (usedMb + incomingMb > limitMb) {
      throw new ForbiddenException(
        `Kuota storage paket ${sub.plan.code} terlampaui (${limitMb} MB). Hapus berkas lama atau upgrade paket`,
      );
    }
  }

  // ====================== REVENUE DASHBOARD ======================

  async getRevenueSummary() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);

    const [subs, invoices, tenantGroups, cancelledLast30] = await Promise.all([
      this.prisma.tenantSubscription.findMany({
        where: { status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] } },
        include: { plan: true },
      }),
      this.prisma.invoice.findMany({
        where: { status: { in: ['OPEN', 'OVERDUE', 'PAID'] } },
        select: { status: true, amount: true, dueAt: true, paidAt: true, currency: true },
      }),
      this.prisma.tenant.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.tenantSubscription.count({
        where: { status: 'CANCELLED', cancelAt: { gte: thirtyDaysAgo } },
      }),
    ]);

    let mrr = 0;
    let activeCount = 0;
    let trialCount = 0;
    let pastDueCount = 0;
    const byPlan: Record<string, number> = {};

    for (const sub of subs) {
      if (sub.status === 'TRIAL') {
        trialCount++;
        continue;
      }
      if (sub.status === 'PAST_DUE') pastDueCount++;
      activeCount++;
      const price = Number(
        sub.billingCycle === 'ANNUAL' ? sub.plan.priceAnnual : sub.plan.priceMonthly,
      );
      mrr += sub.billingCycle === 'ANNUAL' ? price / 12 : price;
      byPlan[sub.plan.code] = (byPlan[sub.plan.code] ?? 0) + 1;
    }

    const outstanding = invoices.filter((i) => i.status === 'OPEN' || i.status === 'OVERDUE');
    const overdue = invoices.filter(
      (i) => i.status === 'OVERDUE' || (i.status === 'OPEN' && i.dueAt < now),
    );
    const paidLast30 = invoices.filter(
      (i) => i.status === 'PAID' && i.paidAt && i.paidAt >= thirtyDaysAgo,
    );

    const tenantByStatus: Record<string, number> = {};
    for (const group of tenantGroups) {
      tenantByStatus[group.status] = group._count._all;
    }

    return {
      mrr: this.roundMoney(mrr),
      arr: this.roundMoney(mrr * 12),
      arpu: activeCount > 0 ? this.roundMoney(mrr / activeCount) : 0,
      activeSubscriptions: activeCount,
      trialSubscriptions: trialCount,
      pastDueSubscriptions: pastDueCount,
      subscriptionsByPlan: byPlan,
      outstandingAmount: this.roundMoney(outstanding.reduce((sum, i) => sum + Number(i.amount), 0)),
      overdueAmount: this.roundMoney(overdue.reduce((sum, i) => sum + Number(i.amount), 0)),
      overdueInvoices: overdue.length,
      paidLast30Amount: this.roundMoney(paidLast30.reduce((sum, i) => sum + Number(i.amount), 0)),
      cancelledLast30,
      churnRate:
        activeCount + cancelledLast30 > 0
          ? Math.round((cancelledLast30 / (activeCount + cancelledLast30)) * 10000) / 100
          : 0,
      tenantsByStatus: tenantByStatus,
      totalTenants: Object.values(tenantByStatus).reduce((sum, n) => sum + n, 0),
      revenueTrend: await this.getRevenueTrend(),
    };
  }

  private async getRevenueTrend(months = 6) {
    const since = new Date();
    since.setMonth(since.getMonth() - (months - 1));
    since.setDate(1);
    since.setHours(0, 0, 0, 0);

    const paid = await this.prisma.invoice.findMany({
      where: { status: 'PAID', paidAt: { gte: since } },
      select: { amount: true, paidAt: true },
    });

    const buckets = new Map<string, number>();
    for (let i = 0; i < months; i++) {
      const d = new Date(since);
      d.setMonth(since.getMonth() + i);
      buckets.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    for (const invoice of paid) {
      if (!invoice.paidAt) continue;
      const key = `${invoice.paidAt.getFullYear()}-${String(invoice.paidAt.getMonth() + 1).padStart(2, '0')}`;
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + Number(invoice.amount));
    }
    return [...buckets.entries()].map(([month, amount]) => ({ month, amount: this.roundMoney(amount) }));
  }

  // ====================== LIFECYCLE / DUNNING ======================

  /**
   * Satu cron idempotent untuk seluruh lifecycle billing:
   * trial/period expiry -> PAST_DUE -> SUSPENDED, invoice renewal, overdue.
   */
  @Cron(CronExpression.EVERY_DAY_AT_1AM, { name: 'billing-lifecycle' })
  async processBillingLifecycle(): Promise<{
    pastDue: number;
    suspended: number;
    invoices: number;
    overdue: number;
  }> {
    const now = new Date();
    const stats = { pastDue: 0, suspended: 0, invoices: 0, overdue: 0 };

    const subs = await this.prisma.tenantSubscription.findMany({
      where: { status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] } },
      include: { plan: true, tenant: { select: { id: true, name: true } } },
    });

    for (const sub of subs) {
      const dueDate =
        sub.status === 'TRIAL' ? sub.trialEndsAt ?? sub.currentPeriodEnd : sub.currentPeriodEnd;
      const graceDays = sub.gracePeriodDays ?? BILLING_GRACE_DAYS;
      const overdueDays = this.daysOverdue(dueDate);

      if ((sub.status === 'TRIAL' || sub.status === 'ACTIVE') && dueDate <= now) {
        await this.prisma.tenantSubscription.update({
          where: { id: sub.id },
          data: { status: 'PAST_DUE', lastDunningAt: now },
        });
        stats.pastDue++;
        void this.notifyTenantAdmins(
          sub.tenantId,
          'Masa langganan berakhir',
          `Langganan ${sub.plan.name} telah berakhir. Anda memiliki masa tenggang ${graceDays} hari sebelum akses dibekukan.`,
          '/admin/platform/subscriptions',
          'billing.subscription.past_due',
        );
      }

      if (sub.status === 'PAST_DUE' && overdueDays > graceDays) {
        await this.prisma.$transaction([
          this.prisma.tenantSubscription.update({
            where: { id: sub.id },
            data: {
              status: 'SUSPENDED',
              suspendedReason: `Melewati masa tenggang ${graceDays} hari`,
              lastDunningAt: now,
            },
          }),
          this.prisma.tenant.update({
            where: { id: sub.tenantId },
            data: { status: 'SUSPENDED' },
          }),
        ]);
        invalidateAccessCache();
        stats.suspended++;
        void this.notifyTenantAdmins(
          sub.tenantId,
          'Akses tenant dibekukan',
          `Langganan ${sub.plan.name} melewati masa tenggang. Akses dibekukan sampai pembayaran diterima.`,
          '/admin/platform/subscriptions',
          'billing.subscription.suspended',
        );
        continue;
      }

      if (
        (sub.status === 'TRIAL' || sub.status === 'ACTIVE') &&
        !sub.cancelAt &&
        dueDate <= new Date(now.getTime() + 7 * 86_400_000)
      ) {
        const periodStart = dueDate;
        const periodEnd = this.addCycle(periodStart, sub.billingCycle);
        const existing = await this.prisma.invoice.findFirst({
          where: {
            subscriptionId: sub.id,
            periodStart,
            periodEnd,
            status: { in: ['DRAFT', 'OPEN', 'OVERDUE', 'PAID'] },
          },
          select: { id: true },
        });
        if (!existing) {
          const invoice = await this.prisma.$transaction((tx) =>
            this.issueInvoiceInTx(
              tx,
              sub as any,
              { periodStart, periodEnd, notes: `Perpanjangan paket ${sub.plan.name}` },
            ),
          );
          if (invoice) {
            stats.invoices++;
            void this.sendInvoiceEmail(invoice.id, sub.tenantId, sub.tenant.name, sub.plan.name);
          }
        }
      }
    }

    const overdue = await this.prisma.invoice.updateMany({
      where: { status: 'OPEN', dueAt: { lt: now } },
      data: { status: 'OVERDUE' },
    });
    stats.overdue = overdue.count;

    if (stats.pastDue || stats.suspended || stats.invoices || stats.overdue) {
      this.logger.log(
        `Billing lifecycle: ${stats.pastDue} past-due, ${stats.suspended} suspended, ` +
          `${stats.invoices} invoice, ${stats.overdue} overdue`,
      );
    }
    return stats;
  }

  /** Backward-compatible entry point for manual dunning. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'billing-dunning' })
  async runDunning(): Promise<number> {
    const result = await this.processBillingLifecycle();
    return result.suspended;
  }

  // ====================== NOTIFICATIONS ======================

  private async notifyTenantAdmins(
    tenantId: string,
    title: string,
    body: string,
    link: string,
    templateKey: string,
  ): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        deletedAt: null,
        userRoles: { some: { role: { isSystem: true } } },
      },
      select: { id: true, email: true },
      take: 20,
    });

    await Promise.all(
      admins.map((admin) =>
        this.notifications
          .send({
            tenantId,
            userId: admin.id,
            templateKey,
            title,
            body,
            link,
          })
          .catch((error) =>
            this.logger.warn(`Notifikasi billing gagal untuk ${admin.id}: ${(error as Error).message}`),
          ),
      ),
    );
  }

  private async sendInvoiceEmail(
    invoiceId: string,
    tenantId: string,
    tenantName: string,
    planName: string,
  ): Promise<void> {
    try {
      const invoice = await this.prisma.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          tenant: { select: { id: true, name: true } },
          subscription: { include: { plan: { select: { code: true, name: true } } } },
          items: true,
        },
      });
      if (!invoice) {
        this.logger.warn(`Invoice ${invoiceId} tidak ditemukan untuk email`);
        return;
      }

      const pdfBuffer = await this.pdfInvoice.generateInvoicePdf(invoiceId);
      const pdfBase64 = pdfBuffer.toString('base64');

      const admins = await this.prisma.user.findMany({
        where: {
          tenantId,
          status: 'ACTIVE',
          deletedAt: null,
          userRoles: { some: { role: { isSystem: true } } },
        },
        select: { email: true },
        take: 10,
      });
      const amount = this.formatMoney(invoice.amount, invoice.currency);
      await Promise.all(
        admins.map((admin) =>
          this.mail.sendMail({
            to: admin.email,
            subject: `Invoice ${invoice.number} - ${tenantName}`,
            text:
              `Invoice baru untuk paket ${planName}.\n\n` +
              `Nomor: ${invoice.number}\n` +
              `Jumlah: ${amount}\n` +
              `Jatuh tempo: ${this.formatDate(invoice.dueAt)}\n\n` +
              `Silakan login ke Flexy HRMS untuk melihat detail invoice.\n` +
              `Lampiran: ${invoice.number}.pdf`,
            html: undefined,
            attachments: [
              {
                filename: `${invoice.number}.pdf`,
                contentType: 'application/pdf',
                data: pdfBase64,
              },
            ],
          }),
        ),
      );
    } catch (error) {
      this.logger.warn(`Email invoice gagal: ${(error as Error).message}`);
    }
  }

  private addCycle(date: Date, cycle: string, trialDays = 0): Date {
    const end = new Date(date);
    if (trialDays > 0) end.setDate(end.getDate() + trialDays);
    else if (cycle === 'ANNUAL') end.setFullYear(end.getFullYear() + 1);
    else end.setMonth(end.getMonth() + 1);
    return end;
  }

  private roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private formatMoney(value: any, currency: string): string {
    const amount = Number(value);
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: currency || 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);
  }

  private formatDate(value: Date): string {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(value);
  }
}

