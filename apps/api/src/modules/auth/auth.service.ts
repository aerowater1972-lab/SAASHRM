import { Injectable, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { MailService } from '../integrations/services/mail.service';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcryptjs';

// Reserved words for tenant domain/slug
const RESERVED_SLUGS = [
  'admin', 'api', 'www', 'app', 'mail', 'ftp', 'localhost',
  'test', 'staging', 'dev', 'prod', 'production', 'demo',
  'support', 'help', 'docs', 'blog', 'news', 'status',
  'dashboard', 'console', 'platform', 'system', 'root',
  'null', 'undefined', 'anonymous', 'guest', 'user',
];

// Disposable email domains
const DISPOSABLE_EMAIL_DOMAINS = [
  'tempmail.com', 'throwaway.email', 'guerrillamail.com',
  'mailinator.com', '10minutemail.com', 'trashmail.com',
  'yopmail.com', 'sharklasers.com', 'guerrillamailblock.com',
  'grr.la', 'dispostable.com', 'maildrop.cc', 'temp-mail.org',
  'fakeinbox.com', 'mailnesia.com', 'tempail.com',
];

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  private isDisposableEmail(email: string): boolean {
    const domain = email.split('@')[1]?.toLowerCase();
    if (!domain) return false;
    return DISPOSABLE_EMAIL_DOMAINS.some(d => domain === d || domain.endsWith('.' + d));
  }

  private sanitizeSlug(slug: string): string {
    const clean = slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

    if (clean.length < 3) {
      throw new BadRequestException('Slug tenant minimal 3 karakter');
    }
    if (clean.length > 50) {
      throw new BadRequestException('Slug tenant maksimal 50 karakter');
    }
    if (RESERVED_SLUGS.includes(clean)) {
      throw new BadRequestException(`Slug "${clean}" adalah kata yang dicadangkan. Pilih slug lain.`);
    }
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(clean)) {
      throw new BadRequestException('Slug harus dimulai dan diakhiri dengan huruf/angka');
    }
    return clean;
  }

  async signup(dto: {
    companyName: string;
    email: string;
    phone?: string;
    employeeCount: string;
    industry: string;
    consent: boolean;
    planCode?: string;
    slug?: string;
    idempotencyKey?: string;
    captchaToken?: string;
  }) {
    if (!dto.consent) {
      throw new BadRequestException('Persetujuan syarat & ketentuan wajib');
    }

    // CAPTCHA validation (placeholder - integrate with Turnstile/hCaptcha in production)
    if (!dto.captchaToken) {
      // In production, validate captchaToken with external service
      // For now, just log a warning
      this.logger.warn('CAPTCHA token not provided - skipping validation in dev mode');
    }

    if (this.isDisposableEmail(dto.email)) {
      throw new BadRequestException('Email disposable tidak diperbolehkan. Gunakan email kerja.');
    }

    // Check idempotency
    if (dto.idempotencyKey) {
      const existing = await this.prisma.tenant.findFirst({
        where: { id: dto.idempotencyKey },
      });
      if (existing) {
        return {
          tenantSlug: existing.id,
          message: 'Tenant sudah ada (idempotent)',
          trialEndsAt: null,
        };
      }
    }

    const existingUser = await this.prisma.user.findFirst({
      where: { email: dto.email },
    });
    if (existingUser) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const slug = dto.slug ? this.sanitizeSlug(dto.slug) : this.sanitizeSlug(dto.email.split('@')[0]);

    const existingTenant = await this.prisma.tenant.findFirst({
      where: { id: slug },
    });
    if (existingTenant) {
      throw new ConflictException('Slug tenant sudah ada, silakan pilih slug lain');
    }

    const tenant = await this.prisma.tenant.create({
      data: {
        id: slug,
        name: dto.companyName,
        domain: `${slug}.flexy-hrms.com`,
        package: (dto.planCode as any) || 'STANDARD',
        status: 'TRIAL',
      },
    });

    const user = await this.prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: dto.email,
        fullName: dto.companyName + ' Admin',
        phone: dto.phone || null,
        locale: 'id',
        status: 'ACTIVE',
      },
    });

    const trialDays = 14;
    const now = new Date();
    const periodEnd = new Date(now.getTime() + trialDays * 86400000);

    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { code: dto.planCode || 'STANDARD', isActive: true },
    });

    const subscription = await this.prisma.tenantSubscription.create({
      data: {
        tenantId: tenant.id,
        planId: plan?.id || 'basic',
        status: 'TRIAL',
        trialEndsAt: periodEnd,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        gracePeriodDays: 7,
      },
      include: { plan: true },
    });

    await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { status: 'TRIAL', package: (dto.planCode as any) || 'STANDARD' },
    });

    const token = randomUUID();
    await this.prisma.notification.create({
      data: {
        tenantId: tenant.id,
        userId: user.id,
        channel: 'EMAIL',
        templateKey: 'verification.token',
        title: 'Verification Token',
        body: token,
        payload: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() },
      },
    });

    await this.mailService.sendMail({
      to: dto.email,
      subject: 'Verifikasi Email - Flexy HRMS',
      text: `Selamat datang di Flexy HRMS!\n\n`
        + `Token verifikasi: ${token}\n`
        + `Token kedaluwarsa setelah 24 jam.\n`
        + `Login ke: https://${tenant.id}.flexy-hrms.com\n`
        + `\n`
        + '— Tim Flexy HRMS',
    });

    return {
      tenantSlug: tenant.id,
      token,
      trialEndsAt: periodEnd,
      message: 'Verifikasi email dikirim ke inbox Anda',
    };
  }

  async verifyEmail(token: string) {
    const tokenNotification = await this.prisma.notification.findFirst({
      where: {
        templateKey: 'verification.token',
        body: token,
      },
    });

    if (!tokenNotification) {
      throw new BadRequestException('Token verifikasi tidak valid atau telah kadaluwarsa');
    }

    const expiresAt = (tokenNotification.payload as any)?.expiresAt;
    if (expiresAt && new Date(expiresAt) < new Date()) {
      throw new BadRequestException('Token verifikasi telah kadaluwarsa');
    }

    const user = await this.prisma.user.findFirst({
      where: { id: tokenNotification.userId },
    });

    if (!user) {
      throw new BadRequestException('User tidak ditemukan');
    }

    await this.prisma.notification.delete({
      where: { id: tokenNotification.id },
    });

    return { redirect: '/setup-onboarding', tenantId: user.tenantId };
  }

  async resendVerificationEmail(email: string) {
    const user = await this.prisma.user.findFirst({
      where: { email },
    });

    if (user) {
      const token = randomUUID();
      await this.prisma.notification.create({
        data: {
          tenantId: user.tenantId,
          userId: user.id,
          channel: 'EMAIL',
          templateKey: 'verification.token',
          title: 'Verification Token',
          body: token,
          payload: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() },
        },
      });

      await this.mailService.sendMail({
        to: email,
        subject: 'Verifikasi Email - Flexy HRMS',
        text: `Token verifikasi: ${token}\nToken kedaluwarsa setelah 24 jam.`,
      });
    }

    return { message: 'Jika email terdaftar, verifikasi telah dikirim' };
  }

  async setPassword(email: string, password: string) {
    if (password.length < 8) {
      throw new BadRequestException('Password minimal 8 karakter');
    }

    const user = await this.prisma.user.findFirst({
      where: { email },
    });

    if (!user) {
      throw new BadRequestException('User tidak ditemukan');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashedPassword },
    });

    this.logger.log(`Password set for user: ${email}`);

    return { message: 'Password berhasil diset', tenantId: user.tenantId };
  }

  async validateSlug(slug: string): Promise<{ valid: boolean; message: string }> {
    try {
      const clean = this.sanitizeSlug(slug);
      const existing = await this.prisma.tenant.findFirst({
        where: { id: clean },
      });
      if (existing) {
        return { valid: false, message: 'Slug sudah digunakan' };
      }
      return { valid: true, message: 'Slug tersedia' };
    } catch (error) {
      return { valid: false, message: (error as Error).message };
    }
  }

  async checkTenantExists(tenantId: string): Promise<{ exists: boolean; status: string; ssoEnabled: boolean }> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
    });

    if (!tenant) {
      return { exists: false, status: 'NOT_FOUND', ssoEnabled: false };
    }

    // Check if SSO is configured
    const ssoConnection = await this.prisma.ssoConnection.findFirst({
      where: { tenantId: tenant.id },
    });

    return {
      exists: true,
      status: tenant.status,
      ssoEnabled: !!ssoConnection,
    };
  }

  async upgradeToPaid(tenantId: string, planCode: string, billingCycle: 'MONTHLY' | 'ANNUAL') {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new BadRequestException('Tenant tidak ditemukan');
    }

    const subscription = await this.prisma.tenantSubscription.findFirst({
      where: { tenantId, status: 'TRIAL' },
      orderBy: { createdAt: 'desc' },
    });

    if (!subscription) {
      throw new BadRequestException('Tidak ada langganan trial aktif');
    }

    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { code: planCode, isActive: true },
    });

    if (!plan) {
      throw new BadRequestException('Paket tidak ditemukan atau tidak aktif');
    }

    const now = new Date();
    const periodEnd = billingCycle === 'ANNUAL'
      ? new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())
      : new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());

    // Update subscription to ACTIVE
    await this.prisma.tenantSubscription.update({
      where: { id: subscription.id },
      data: {
        status: 'ACTIVE',
        planId: plan.id,
        billingCycle,
        trialEndsAt: null,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });

    // Update tenant
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'ACTIVE', package: planCode as any },
    });

    this.logger.log(`Tenant ${tenantId} upgraded to ${planCode} (${billingCycle})`);

    return {
      success: true,
      message: `Berhasil upgrade ke paket ${plan.name}`,
      planCode,
      billingCycle,
      periodEnd,
    };
  }

  async listPlans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { priceMonthly: 'asc' },
    });
    return plans.map(p => ({
      code: p.code,
      name: p.name,
      priceMonthly: p.priceMonthly,
      priceAnnual: p.priceAnnual,
      maxEmployees: p.maxEmployees,
    }));
  }
}