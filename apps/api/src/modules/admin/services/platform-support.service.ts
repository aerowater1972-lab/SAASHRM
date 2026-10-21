import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@common/prisma/prisma.service';
import {
  AddTicketNoteDto,
  CreateTicketDto,
  TicketListQueryDto,
  UpdateTicketDto,
} from '../dto/platform-operations.dto';

const SLA_HOURS: Record<string, number> = {
  URGENT: 4,
  HIGH: 8,
  NORMAL: 24,
  LOW: 72,
};

@Injectable()
export class PlatformSupportService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: TicketListQueryDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.tenantId) where.tenantId = query.tenantId;
    if (query.search) {
      where.OR = [
        { number: { contains: query.search, mode: 'insensitive' } },
        { subject: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        orderBy: [{ status: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    const tenantIds = Array.from(new Set(data.map((ticket) => ticket.tenantId)));
    const tenants = tenantIds.length
      ? await this.prisma.tenant.findMany({
          where: { id: { in: tenantIds } },
          select: { id: true, name: true },
        })
      : [];
    const tenantMap = new Map(tenants.map((tenant) => [tenant.id, tenant.name]));

    return {
      data: data.map((ticket) => ({
        ...ticket,
        tenantName: tenantMap.get(ticket.tenantId) ?? null,
        slaBreached: ticket.slaDueAt
          ? !['RESOLVED', 'CLOSED'].includes(ticket.status) && ticket.slaDueAt < new Date()
          : false,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async get(id: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: { notes: { orderBy: { createdAt: 'asc' } } },
    });
    if (!ticket) throw new NotFoundException(`Ticket ${id} not found`);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: ticket.tenantId },
      select: { id: true, name: true, status: true },
    });
    const assignee = ticket.assignedToId
      ? await this.prisma.user.findUnique({
          where: { id: ticket.assignedToId },
          select: { id: true, fullName: true, email: true },
        })
      : null;
    return { ...ticket, tenant, assignee };
  }

  async create(dto: CreateTicketDto, actorId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: dto.tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) throw new NotFoundException(`Tenant ${dto.tenantId} not found`);
    if (dto.assignedToId) await this.assertPlatformUser(dto.assignedToId);

    const priority = dto.priority ?? 'NORMAL';
    const slaDueAt = new Date(Date.now() + (SLA_HOURS[priority] ?? 24) * 3_600_000);
    const number = await this.nextNumber();

    return this.prisma.supportTicket.create({
      data: {
        number,
        tenantId: dto.tenantId,
        subject: dto.subject.trim(),
        description: dto.description,
        category: dto.category,
        priority,
        assignedToId: dto.assignedToId,
        createdById: actorId,
        slaDueAt,
      },
    });
  }

  async update(id: string, dto: UpdateTicketDto, actorId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException(`Ticket ${id} not found`);
    if (dto.assignedToId) await this.assertPlatformUser(dto.assignedToId);

    const sllDueAt =
      dto.priority && dto.priority !== ticket.priority
        ? new Date(ticket.createdAt.getTime() + (SLA_HOURS[dto.priority] ?? 24) * 3_600_000)
        : undefined;

    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: dto.status,
        priority: dto.priority,
        assignedToId: dto.assignedToId,
        resolution: dto.resolution,
        category: dto.category,
        slaDueAt: sllDueAt,
        firstResponseAt: ticket.firstResponseAt ?? (dto.status ? new Date() : undefined),
        resolvedAt:
          dto.status === 'RESOLVED' && ticket.status !== 'RESOLVED' ? new Date() : undefined,
      },
    });

    if (dto.resolution || dto.status) {
      await this.prisma.supportTicketNote.create({
        data: {
          ticketId: id,
          authorId: actorId,
          body: dto.resolution
            ? `Resolution: ${dto.resolution}`
            : `Status changed from ${ticket.status} to ${dto.status}`,
          internal: true,
        },
      });
    }
    return updated;
  }

  async addNote(id: string, dto: AddTicketNoteDto, actorId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException(`Ticket ${id} not found`);
    const author = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { fullName: true },
    });
    const [note] = await this.prisma.$transaction([
      this.prisma.supportTicketNote.create({
        data: {
          ticketId: id,
          authorId: actorId,
          authorName: author?.fullName,
          body: dto.note,
          internal: true,
        },
      }),
      this.prisma.supportTicket.update({
        where: { id },
        data: {
          firstResponseAt: ticket.firstResponseAt ?? new Date(),
          status: ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status,
        },
      }),
    ]);
    return note;
  }

  async stats() {
    const [byStatus, byPriority, breached, unassigned] = await Promise.all([
      this.prisma.supportTicket.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.supportTicket.groupBy({ by: ['priority'], _count: { _all: true } }),
      this.prisma.supportTicket.count({
        where: {
          status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] },
          slaDueAt: { lt: new Date() },
        },
      }),
      this.prisma.supportTicket.count({
        where: {
          status: { in: ['OPEN', 'IN_PROGRESS'] },
          assignedToId: null,
        },
      }),
    ]);
    return {
      byStatus: Object.fromEntries(byStatus.map((g) => [g.status, g._count._all])),
      byPriority: Object.fromEntries(byPriority.map((g) => [g.priority, g._count._all])),
      slaBreached: breached,
      unassigned,
      open:
        (byStatus.find((s) => s.status === 'OPEN')?._count._all ?? 0) +
        (byStatus.find((s) => s.status === 'IN_PROGRESS')?._count._all ?? 0) +
        (byStatus.find((s) => s.status === 'WAITING_CUSTOMER')?._count._all ?? 0),
    };
  }

  @Cron(CronExpression.EVERY_30_MINUTES, { name: 'support-sla-scan' })
  async scanSlaBreaches(): Promise<number> {
    return this.prisma.supportTicket.count({
      where: {
        status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] },
        slaDueAt: { lt: new Date() },
      },
    });
  }

  private async nextNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `TKT-${year}-`;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const count = await this.prisma.supportTicket.count({
        where: { number: { startsWith: prefix } },
      });
      const candidate = `${prefix}${String(count + 1 + attempt).padStart(4, '0')}`;
      const exists = await this.prisma.supportTicket.findUnique({ where: { number: candidate } });
      if (!exists) return candidate;
    }
    return `${prefix}${Date.now().toString(36).toUpperCase()}`;
  }

  private async assertPlatformUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isPlatformAdmin: true },
    });
    if (!user?.isPlatformAdmin) {
      throw new BadRequestException('Ticket hanya dapat di-assign ke platform admin');
    }
  }
}
