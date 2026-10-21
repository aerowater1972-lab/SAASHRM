import { Injectable, NotFoundException, BadRequestException, Optional, Inject } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { AnnouncementStatus, AnnouncementAudience, AnnouncementType, AnnouncementPriority } from '@prisma/client';
import { CreateAnnouncementDto, UpdateAnnouncementDto, UpdateAnnouncementStatusDto } from '../dto/announcement.dto';
import { MailService } from '@modules/integrations/services/mail.service';

@Injectable()
export class AnnouncementService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly mail?: MailService,
  ) {}

  async findAll(
    tenantId: string,
    userId: string,
    filters: { status?: string; type?: string; search?: string; mine?: string },
  ) {
    const where: any = { tenantId, deletedAt: null };
    if (filters.status) where.status = filters.status;
    if (filters.type) where.type = filters.type;
    if (filters.mine === 'true') where.createdById = userId;
    if (filters.search) {
      where.OR = [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { content: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const current = new Date();
    const announcements = await this.prisma.announcement.findMany({
      where,
      include: { creator: { select: { id: true, fullName: true, email: true } } },
      orderBy: [{ publishAt: 'desc' }, { createdAt: 'desc' }],
    });

    return announcements.map((a) => ({
      ...a,
      isExpired: a.expireAt ? a.expireAt < current : false,
    }));
  }

  async findById(tenantId: string, id: string) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { creator: { select: { id: true, fullName: true, email: true } } },
    });
    if (!announcement) throw new NotFoundException('Announcement not found');

    const now = new Date();
    return {
      ...announcement,
      isExpired: announcement.expireAt ? announcement.expireAt < now : false,
    };
  }

  async create(tenantId: string, userId: string, dto: CreateAnnouncementDto) {
    if (dto.targetAudience === AnnouncementAudience.DEPARTMENT && dto.targetIds?.length) {
      const departments = await this.prisma.department.findMany({
        where: { id: { in: dto.targetIds }, tenantId },
        select: { id: true },
      });
      if (departments.length !== dto.targetIds.length) {
        throw new BadRequestException('One or more department targets not found');
      }
    }

    const now = new Date();
    const publishAt = dto.publishAt ? new Date(dto.publishAt) : null;
    const isScheduled = publishAt !== null && publishAt > now;
    const status = isScheduled && !dto.status
      ? AnnouncementStatus.SCHEDULED
      : (dto.status ?? AnnouncementStatus.DRAFT);

    return this.prisma.announcement.create({
      data: {
        tenantId,
        title: dto.title,
        content: dto.content,
        type: dto.type ?? AnnouncementType.GENERAL,
        priority: dto.priority ?? AnnouncementPriority.NORMAL,
        status,
        targetAudience: dto.targetAudience ?? AnnouncementAudience.ALL,
        targetIds: dto.targetIds ?? [],
        publishAt,
        expireAt: dto.expireAt ? new Date(dto.expireAt) : null,
        attachmentUrls: dto.attachmentUrls ?? [],
        readReceiptRequired: dto.readReceiptRequired ?? false,
        allowComments: dto.allowComments ?? true,
        createdById: userId,
      },
      include: { creator: { select: { id: true, fullName: true, email: true } } },
    }).then(async (announcement) => {
      if (status === AnnouncementStatus.PUBLISHED && this.mail) {
        await this.sendAnnouncementEmail(tenantId, announcement).catch(() => undefined);
      }
      return announcement;
    });
  }

  async update(tenantId: string, id: string, dto: UpdateAnnouncementDto) {
    const existing = await this.prisma.announcement.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Announcement not found');

    const wasPublished = existing.status === AnnouncementStatus.PUBLISHED;

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.targetAudience !== undefined) data.targetAudience = dto.targetAudience;
    if (dto.targetIds !== undefined) data.targetIds = dto.targetIds;
    if (dto.publishAt !== undefined) data.publishAt = new Date(dto.publishAt);
    if (dto.expireAt !== undefined) data.expireAt = dto.expireAt ? new Date(dto.expireAt) : null;
    if (dto.attachmentUrls !== undefined) data.attachmentUrls = dto.attachmentUrls;
    if (dto.readReceiptRequired !== undefined) data.readReceiptRequired = dto.readReceiptRequired;
    if (dto.allowComments !== undefined) data.allowComments = dto.allowComments;

    const announcement = await this.prisma.announcement.update({ where: { id }, data, include: { creator: { select: { id: true, fullName: true, email: true } } } });
    if (!wasPublished && announcement.status === AnnouncementStatus.PUBLISHED && this.mail) {
      await this.sendAnnouncementEmail(tenantId, announcement).catch(() => undefined);
    }
    if (announcement.status === AnnouncementStatus.SCHEDULED && announcement.publishAt) {
      if (new Date(announcement.publishAt) <= new Date()) {
        return this.prisma.announcement.update({
          where: { id },
          data: { status: AnnouncementStatus.PUBLISHED },
          include: { creator: { select: { id: true, fullName: true, email: true } } },
        }).then(async (updated) => {
          if (this.mail) await this.sendAnnouncementEmail(tenantId, updated).catch(() => undefined);
          return updated;
        });
      }
    }
    return announcement;
  }

  async updateStatus(tenantId: string, id: string, dto: UpdateAnnouncementStatusDto) {
    const existing = await this.prisma.announcement.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Announcement not found');

    const wasPublished = existing.status === AnnouncementStatus.PUBLISHED;

    const result = await this.prisma.announcement.update({
      where: { id },
      data: { status: dto.status, publishAt: dto.status === AnnouncementStatus.PUBLISHED ? existing.publishAt ?? new Date() : existing.publishAt },
      include: { creator: { select: { id: true, fullName: true, email: true } } },
    });

    if (!wasPublished && dto.status === AnnouncementStatus.PUBLISHED && this.mail) {
      await this.sendAnnouncementEmail(tenantId, result).catch(() => undefined);
    }

    return result;
  }

  async delete(tenantId: string, id: string) {
    const existing = await this.prisma.announcement.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Announcement not found');
    await this.prisma.announcement.update({ where: { id }, data: { deletedAt: new Date() } });
    return { deleted: true };
  }

  async publishNow(tenantId: string, id: string) {
    const existing = await this.prisma.announcement.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Announcement not found');
    return this.prisma.announcement.update({
      where: { id },
      data: { status: AnnouncementStatus.PUBLISHED, publishAt: new Date() },
      include: { creator: { select: { id: true, fullName: true, email: true } } },
    }).then(async (announcement) => {
      if (this.mail) await this.sendAnnouncementEmail(tenantId, announcement).catch(() => undefined);
      return announcement;
    });
  }

  /**
   * Best-effort email notification to target audience of a published announcement.
   * Resolves recipients based on targetAudience/targetIds; falls back to ALL users.
   */
  private async sendAnnouncementEmail(tenantId: string, announcement: any) {
    if (!this.mail) return;

    let userEmails: string[] = [];

    if (announcement.targetAudience === AnnouncementAudience.ALL || !announcement.targetAudience) {
      const users = await this.prisma.user.findMany({
        where: { tenantId, deletedAt: null, status: { not: 'INACTIVE' } },
        select: { email: true },
      });
      userEmails = users.map((u) => u.email).filter(Boolean);
    } else if (announcement.targetAudience === AnnouncementAudience.USER && announcement.targetIds?.length) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: announcement.targetIds }, tenantId, deletedAt: null },
        select: { email: true },
      });
      userEmails = users.map((u) => u.email).filter(Boolean);
    } else if (announcement.targetAudience === AnnouncementAudience.DEPARTMENT && announcement.targetIds?.length) {
      const employees = await this.prisma.employee.findMany({
        where: {
          tenantId,
          deletedAt: null,
          employments: {
            some: { departmentId: { in: announcement.targetIds }, isActive: true },
          },
        },
        select: { email: true },
      });
      userEmails = employees.map((e) => e.email).filter(Boolean);
    } else if (announcement.targetAudience === AnnouncementAudience.ROLE && announcement.targetIds?.length) {
      const users = await this.prisma.user.findMany({
        where: { tenantId, deletedAt: null },
        select: { email: true, userRoles: { select: { roleId: true } } },
      });
      userEmails = users
        .filter((u) => u.userRoles?.some((ur) => announcement.targetIds!.includes(ur.roleId)))
        .map((u) => u.email)
        .filter(Boolean);
    }

    if (!userEmails.length) return;

    const creator = announcement.creator?.fullName || 'System';
    const subject = `[Flexy HRMS] ${announcement.title}`;
    const html = `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1f2937;">${announcement.title}</h2>
        <p style="color: #4b5563; line-height: 1.6;">${announcement.content}</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
        <p style="color: #6b7280; font-size: 14px;">
          Posted by <strong>${creator}</strong> on ${new Date(announcement.createdAt).toLocaleDateString()}<br>
          Type: ${announcement.type} | Priority: ${announcement.priority}
        </p>
      </div>
    `;

    await Promise.allSettled(userEmails.map((to) =>
      this.mail!.sendMail({ to, subject, text: announcement.content, html })
    ));
  }

  async stats(tenantId: string) {
    const [total, published, scheduled, draft, types] = await Promise.all([
      this.prisma.announcement.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.announcement.count({ where: { tenantId, deletedAt: null, status: AnnouncementStatus.PUBLISHED } }),
      this.prisma.announcement.count({ where: { tenantId, deletedAt: null, status: AnnouncementStatus.SCHEDULED } }),
      this.prisma.announcement.count({ where: { tenantId, deletedAt: null, status: AnnouncementStatus.DRAFT } }),
      this.prisma.announcement.groupBy({
        by: ['type'],
        where: { tenantId, deletedAt: null },
        _count: { _all: true },
      }) as any,
    ]);

    return {
      total,
      published,
      scheduled,
      drafts: draft,
      byType: types.map((t: any) => ({ type: t.type, count: t._count._all })),
    };
  }
}