import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { BillingService } from '@modules/billing/services/billing.service';
import { MailService } from '@modules/integrations/services/mail.service';
import { invalidateAccessCache } from '@common/guards/tenant-access.guard';
import { CreateTenantDto } from '../dto/create-tenant.dto';
import { UpdateTenantDto, BulkUpdateTenantDto } from '../dto/update-tenant.dto';
import { CreateEntityDto } from '../dto/create-entity.dto';

const DEFAULT_LEAVE_TYPES = [
  {
    name: 'Cuti Tahunan',
    code: 'CUTI',
    description: 'Cuti tahunan karyawan',
    isPaid: true,
    annualEntitlementDays: 12,
    isBalanceDeducting: true,
  },
  {
    name: 'Izin',
    code: 'IZIN',
    description: 'Izin tidak dibayar',
    isPaid: false,
    isBalanceDeducting: false,
  },
  {
    name: 'Sakit',
    code: 'SAKIT',
    description: 'Sakit dengan surat dokter',
    isPaid: true,
    requiresDocument: true,
    isBalanceDeducting: false,
  },
  {
    name: 'Cuti Melahirkan',
    code: 'MELAHIRKAN',
    description: 'Cuti melahirkan',
    isPaid: true,
    maxConsecutiveDays: 90,
    genderRestriction: 'FEMALE' as const,
    isBalanceDeducting: false,
  },
  {
    name: 'Cuti Haid',
    code: 'HAID',
    description: 'Cuti haid',
    isPaid: true,
    sameDayApproval: true,
    genderRestriction: 'FEMALE' as const,
    isBalanceDeducting: false,
  },
];

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async create(dto: CreateTenantDto, actorId?: string) {
    const existing = await this.prisma.tenant.findUnique({ where: { name: dto.name } });
    if (existing) {
      throw new ConflictException(`Tenant "${dto.name}" already exists`);
    }
    if (dto.domain) {
      const domainTaken = await this.prisma.tenant.findUnique({ where: { domain: dto.domain } });
      if (domainTaken) throw new ConflictException(`Domain "${dto.domain}" already used`);
    }
    if (dto.parentTenantId) {
      await this.assertNoCycle(dto.parentTenantId, null);
    }

    const admin = dto.admin;
    if (admin) {
      const duplicate = await this.prisma.user.findFirst({
        where: { email: admin.email.toLowerCase(), deletedAt: null },
      });
      if (duplicate) {
        throw new ConflictException(`Email admin "${admin.email}" sudah terdaftar`);
      }
    }

    const temporaryPassword = admin && !admin.password ? this.generatePassword() : undefined;
    const adminPassword = admin ? admin.password ?? temporaryPassword! : undefined;
    const passwordHash = adminPassword ? await bcrypt.hash(adminPassword, 12) : undefined;
    const wantsTrial = Boolean(dto.planId && (dto.trialDays ?? 0) > 0);

    const provisioned = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: dto.name,
          domain: dto.domain,
          package: dto.package ?? 'STANDARD',
          status: wantsTrial ? 'TRIAL' : 'ACTIVE',
          settings: dto.settings ?? {},
          parentTenantId: dto.parentTenantId,
        },
      });

      const entity = await tx.tenantEntity.create({
        data: {
          tenantId: tenant.id,
          name: dto.entityName?.trim() || dto.name,
          code: 'HQ',
          city: dto.city,
          province: dto.province,
          timezone: 'Asia/Jakarta',
        },
      });

      await tx.tenantBranding.create({
        data: { tenantId: tenant.id },
      });

      await tx.leaveType.createMany({
        data: DEFAULT_LEAVE_TYPES.map((lt) => ({ ...lt, tenantId: tenant.id })),
        skipDuplicates: true,
      });

      const roles = await this.createDefaultRoles(tx, tenant.id);

      let adminUser: { id: string; email: string; fullName: string } | null = null;
      if (admin && passwordHash) {
        adminUser = await tx.user.create({
          data: {
            tenantId: tenant.id,
            email: admin.email.toLowerCase(),
            fullName: admin.fullName,
            phone: admin.phone,
            passwordHash,
            status: 'ACTIVE',
            userRoles: { create: { roleId: roles.adminRoleId } },
          },
          select: { id: true, email: true, fullName: true },
        });
      }

      return { tenant, entity, roles, adminUser };
    });

    if (dto.planId) {
      await this.billing.assignSubscription(provisioned.tenant.id, {
        planId: dto.planId,
        billingCycle: dto.billingCycle ?? 'MONTHLY',
        trialDays: dto.trialDays ?? 0,
        issueInvoice: !wantsTrial,
      });
    }

    if (admin && temporaryPassword) {
      const loginUrl = `${this.config.get<string>('APP_FRONTEND_URL') ?? 'http://localhost:3001'}/login`;
      void this.mail
        .sendMail({
          to: admin.email,
          subject: `Selamat datang di Flexy HRMS - ${provisioned.tenant.name}`,
          text:
            `Akun admin tenant Anda sudah dibuat.\n\n` +
            `Tenant: ${provisioned.tenant.name}\n` +
            `Email: ${admin.email}\n` +
            `Password sementara: ${temporaryPassword}\n` +
            `Login: ${loginUrl}\n\n` +
            `Segera ganti password setelah login pertama.`,
        })
        .catch((err) =>
          this.logger.warn(`Gagal mengirim email onboarding: ${(err as Error).message}`),
        );
    }

    this.logger.log(
      `Tenant ${provisioned.tenant.id} provisioned by ${actorId ?? 'system'} ` +
        `(admin=${provisioned.adminUser?.email ?? '-'}, entity=${provisioned.entity.code})`,
    );

    return {
      ...provisioned.tenant,
      entity: provisioned.entity,
      admin: provisioned.adminUser,
      temporaryPassword,
      onboarding: {
        adminCreated: Boolean(provisioned.adminUser),
        entityCreated: true,
        defaultsCreated: true,
      },
    };
  }

  async findAll(options: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  } = {}) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    const where: Prisma.TenantWhereInput = { deletedAt: null };
    if (options.status) where.status = options.status as any;
    if (options.search) {
      where.OR = [
        { name: { contains: options.search, mode: 'insensitive' } },
        { domain: { contains: options.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        include: {
          subscriptions: {
            include: { plan: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          _count: { select: { users: true, employees: true, entities: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async listPublic() {
    return this.prisma.tenant.findMany({
      where: {
        deletedAt: null,
        status: { in: ['ACTIVE', 'TRIAL'] },
      },
      select: { id: true, name: true, domain: true },
      orderBy: { name: 'asc' },
      take: 500,
    });
  }

  async findById(id: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
      include: {
        entities: { where: { deletedAt: null } },
        parentTenant: true,
        childTenants: true,
        tenantBranding: true,
        subscriptions: {
          include: { plan: true },
          orderBy: { createdAt: 'desc' },
        },
        _count: { select: { users: true, employees: true, entities: true } },
      },
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant ${id} not found`);
    }
    return tenant;
  }

  async update(id: string, dto: UpdateTenantDto) {
    const current = await this.findById(id);
    if (dto.parentTenantId !== undefined && dto.parentTenantId !== null) {
      if (dto.parentTenantId === id) {
        throw new BadRequestException('Tenant cannot be its own parent');
      }
      await this.assertNoCycle(dto.parentTenantId, id);
    }
    if (dto.domain && dto.domain !== current.domain) {
      const taken = await this.prisma.tenant.findUnique({ where: { domain: dto.domain } });
      if (taken) throw new ConflictException(`Domain "${dto.domain}" already used`);
    }

    const updated = await this.prisma.tenant.update({ where: { id }, data: dto });
    if (dto.status && dto.status !== current.status) {
      invalidateAccessCache();
    }
    return updated;
  }

  async updateDomain(id: string, domain: string | null) {
    const current = await this.findById(id);
    if (domain && domain !== current.domain) {
      const taken = await this.prisma.tenant.findUnique({ where: { domain } });
      if (taken) throw new ConflictException(`Domain "${domain}" already used`);
    }
    return this.prisma.tenant.update({
      where: { id },
      data: { domain, customDomainVerified: domain ? current.customDomainVerified : false },
    });
  }

  async verifyDomain(id: string, verified: boolean) {
    const current = await this.findById(id);
    return this.prisma.tenant.update({
      where: { id },
      data: {
        customDomainVerified: verified === true,
        customDomainVerifiedAt: verified === true ? new Date() : null,
      },
    });
  }

  async suspend(id: string, reason: string, actorId?: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('Alasan suspend wajib diisi');
    }
    const tenant = await this.findById(id);
    const settings = {
      ...((tenant.settings as Record<string, unknown> | null) ?? {}),
      platformSuspendReason: reason.trim(),
      suspendedAt: new Date().toISOString(),
      suspendedBy: actorId ?? 'system',
    };
    const updated = await this.prisma.tenant.update({
      where: { id },
      data: { status: 'SUSPENDED', settings: settings as any },
    });
    invalidateAccessCache();
    return updated;
  }

  async reactivate(id: string, actorId?: string) {
    const tenant = await this.findById(id);
    const settings = { ...((tenant.settings as Record<string, unknown> | null) ?? {}) };
    delete settings.platformSuspendReason;
    delete settings.suspendedAt;
    delete settings.suspendedBy;

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.update({
        where: { id },
        data: { status: 'ACTIVE', settings: settings as any },
      });
      const suspended = await tx.tenantSubscription.findFirst({
        where: { tenantId: id, status: 'SUSPENDED' },
        orderBy: { createdAt: 'desc' },
      });
      if (suspended) {
        const now = new Date();
        const end = new Date(now);
        if (suspended.billingCycle === 'ANNUAL') end.setFullYear(end.getFullYear() + 1);
        else end.setMonth(end.getMonth() + 1);
        await tx.tenantSubscription.update({
          where: { id: suspended.id },
          data: {
            status: 'ACTIVE',
            currentPeriodStart: now,
            currentPeriodEnd: end,
            suspendedReason: null,
          },
        });
      }
      return updated;
    });

    this.logger.log(`Tenant ${id} reactivated by ${actorId ?? 'system'}`);
    invalidateAccessCache();
    return result;
  }

  async remove(id: string, actorId?: string) {
    const tenant = await this.findById(id);
    if (id === 'default') {
      throw new BadRequestException('Tenant default tidak boleh dihapus');
    }
    const updated = await this.prisma.tenant.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'SUSPENDED',
        settings: {
          ...((tenant.settings as Record<string, unknown> | null) ?? {}),
          platformDeletedBy: actorId ?? 'system',
          platformDeletedAt: new Date().toISOString(),
        } as any,
      },
    });
    invalidateAccessCache();
    return { message: 'Tenant dihapus (soft delete)', tenant: updated };
  }

  async restore(id: string, actorId?: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException(`Tenant ${id} not found`);
    if (!tenant.deletedAt) return tenant;
    const settings = { ...((tenant.settings as Record<string, unknown> | null) ?? {}) };
    delete settings.platformDeletedBy;
    delete settings.platformDeletedAt;
    const updated = await this.prisma.tenant.update({
      where: { id },
      data: { deletedAt: null, status: 'ACTIVE', settings: settings as any },
    });
    this.logger.log(`Tenant ${id} restored by ${actorId ?? 'system'}`);
    invalidateAccessCache();
    return updated;
  }

  async getHierarchy(rootId: string) {
    await this.findById(rootId);
    const all = await this.prisma.tenant.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, parentTenantId: true, status: true, package: true },
    });
    const byParent = new Map<string | null, typeof all>();
    for (const t of all) {
      const key = t.parentTenantId ?? null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(t);
    }
    const build = (id: string, depth: number): any => {
      const node = all.find((t) => t.id === id)!;
      const children = (byParent.get(id) ?? []).map((c) => build(c.id, depth + 1));
      return { ...node, depth, children };
    };
    return build(rootId, 0);
  }

  async getDescendants(id: string) {
    await this.findById(id);
    const all = await this.prisma.tenant.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, parentTenantId: true },
    });
    const byParent = new Map<string | null, typeof all>();
    for (const t of all) {
      const key = t.parentTenantId ?? null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(t);
    }
    const result: Array<{ id: string; name: string; depth: number }> = [];
    const walk = (parentId: string, depth: number) => {
      for (const child of byParent.get(parentId) ?? []) {
        result.push({ id: child.id, name: child.name, depth });
        walk(child.id, depth + 1);
      }
    };
    walk(id, 1);
    return result;
  }

  async bulkChangeTenant(dto: BulkUpdateTenantDto) {
    const { tenantIds, status, package: packageName, parentTenantId } = dto;

    if (!tenantIds || tenantIds.length === 0) {
      throw new BadRequestException('Tenant IDs are required');
    }

    const validStatuses = ['ACTIVE', 'SUSPENDED', 'TRIAL', 'EXPIRED'];
    if (status && !validStatuses.includes(status)) {
      throw new BadRequestException(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const existingTenants = await this.prisma.tenant.findMany({
      where: { id: { in: tenantIds } },
      select: { id: true, status: true, package: true, parentTenantId: true },
    });

    if (existingTenants.length !== tenantIds.length) {
      const existingIds = existingTenants.map((t) => t.id);
      const missingIds = tenantIds.filter((id) => !existingIds.includes(id));
      throw new NotFoundException(`Tenants not found: ${missingIds.join(', ')}`);
    }

    const updatePromises = existingTenants.map((tenant) =>
      this.prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          status,
          ...(packageName && { package: packageName }),
          ...(parentTenantId !== undefined && { parentTenantId }),
        },
      }),
    );

    await Promise.all(updatePromises);

    return {
      success: true,
      updatedCount: existingTenants.length,
    };
  }

  async createEntity(tenantId: string, dto: CreateEntityDto) {
    await this.findById(tenantId);
    const existing = await this.prisma.tenantEntity.findUnique({
      where: { tenantId_code: { tenantId, code: dto.code } },
    });
    if (existing) {
      throw new ConflictException(`Entity with code "${dto.code}" already exists in this tenant`);
    }
    return this.prisma.tenantEntity.create({
      data: { ...dto, tenantId },
    });
  }

  async listEntities(tenantId: string) {
    await this.findById(tenantId);
    return this.prisma.tenantEntity.findMany({
      where: { tenantId, deletedAt: null },
      include: { children: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async createDefaultRoles(tx: Prisma.TransactionClient, tenantId: string) {
    const sourceRoles = await tx.role.findMany({
      where: { id: { in: ['role-hr', 'role-manager', 'role-employee'] } },
      include: {
        rolePermissions: {
          include: { permission: { select: { module: true, action: true } } },
        },
      },
    });

    const sourceById = new Map(sourceRoles.map((r) => [r.id, r]));
    const createFrom = async (sourceId: string, fallbackName: string) => {
      const source = sourceById.get(sourceId);
      const allowed = (source?.rolePermissions ?? []).filter((rp) => {
        const module = rp.permission.module;
        return !module.startsWith('platform:') && !module.startsWith('admin:tenant:') && module !== 'admin:entity';
      });
      return tx.role.create({
        data: {
          tenantId,
          name: fallbackName,
          description: source?.description ?? fallbackName,
          isSystem: true,
          rolePermissions: allowed.length
            ? {
                create: allowed.map((rp) => ({
                  permissionId: rp.permissionId,
                  scope: rp.scope ?? 'ALL',
                })),
              }
            : undefined,
        },
      });
    };

    const adminRole = await createFrom('role-hr', 'HR Admin');
    await createFrom('role-manager', 'Manager');
    await createFrom('role-employee', 'Employee');
    return { adminRoleId: adminRole.id };
  }

  private generatePassword(): string {
    return `${randomBytes(9).toString('hex')}Aa1!`;
  }

  private async assertNoCycle(parentId: string, childId: string | null) {
    let cursor: string | null = parentId;
    const visited = new Set<string>();
    while (cursor) {
      if (cursor === childId) {
        throw new BadRequestException('Setting this parent would create a cycle');
      }
      if (visited.has(cursor)) break;
      visited.add(cursor);
      const parent: any = await this.prisma.tenant.findUnique({
        where: { id: cursor },
        select: { parentTenantId: true },
      });
      cursor = parent?.parentTenantId ?? null;
    }
  }
}
