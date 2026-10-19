import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { EventType } from '@prisma/client';
import { CreateEventCalendarDto, UpdateEventCalendarDto, EventCalendarListParams } from '../dto/event-calendar.dto';
import { NotificationService } from '@modules/shared/notification/notification.service';
import { MailService } from '@modules/integrations/services/mail.service';

@Injectable()
export class EventCalendarService {
  private readonly logger = new Logger(EventCalendarService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    @Optional() private readonly mail: MailService | null,
  ) {}

  async findAll(tenantId: string, filters: EventCalendarListParams) {
    const where: any = { tenantId, deletedAt: null };
    if (filters.type) where.type = filters.type;
    if (filters.employeeId) where.relatedEmployeeId = filters.employeeId;

    const now = new Date();
    if (filters.upcoming === 'true') {
      where.eventDate = { gte: now };
    }

    const page = filters.page && parseInt(filters.page, 10) > 0 ? parseInt(filters.page, 10) : 1;
    const limit = filters.limit && parseInt(filters.limit, 10) > 0 ? Math.min(parseInt(filters.limit, 10), 50) : 20;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.eventCalendar.findMany({
        where,
        include: {
          relatedEmployee: { select: { id: true, employeeId: true, fullName: true, email: true } },
          createdBy: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: [{ eventDate: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.eventCalendar.count({ where }),
    ]);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return {
      items: items.map((e) => ({
        ...e,
        daysUntil: Math.ceil((e.eventDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
        isUpcoming: e.eventDate >= today,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async findById(tenantId: string, id: string) {
    const event = await this.prisma.eventCalendar.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        relatedEmployee: { select: { id: true, employeeId: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    if (!event) throw new NotFoundException('Event not found');

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return {
      ...event,
      daysUntil: Math.ceil((event.eventDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
      isUpcoming: event.eventDate >= today,
    };
  }

  async create(tenantId: string, userId: string, dto: CreateEventCalendarDto) {
    if (dto.relatedEmployeeId) {
      const employee = await this.prisma.employee.findFirst({
        where: { id: dto.relatedEmployeeId, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!employee) throw new BadRequestException('Related employee not found');
    }

    const reminderDays = Array.isArray(dto.reminderDaysAhead) ? dto.reminderDaysAhead : [];

    return this.prisma.eventCalendar.create({
      data: {
        tenantId,
        title: dto.title,
        description: dto.description ?? null,
        type: dto.type ?? EventType.OTHER,
        eventDate: new Date(dto.eventDate),
        isRecurring: dto.isRecurring ?? false,
        reminderDaysAhead: reminderDays,
        relatedEmployeeId: dto.relatedEmployeeId ?? null,
        createdById: userId,
      },
      include: {
        relatedEmployee: { select: { id: true, employeeId: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async update(tenantId: string, id: string, dto: UpdateEventCalendarDto) {
    const existing = await this.prisma.eventCalendar.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Event not found');

    if (dto.relatedEmployeeId) {
      const employee = await this.prisma.employee.findFirst({
        where: { id: dto.relatedEmployeeId, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!employee) throw new BadRequestException('Related employee not found');
    }

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.eventDate !== undefined) data.eventDate = new Date(dto.eventDate);
    if (dto.isRecurring !== undefined) data.isRecurring = dto.isRecurring;
    if (dto.reminderDaysAhead !== undefined) data.reminderDaysAhead = dto.reminderDaysAhead;
    if (dto.relatedEmployeeId !== undefined) data.relatedEmployeeId = dto.relatedEmployeeId;

    return this.prisma.eventCalendar.update({ where: { id }, data });
  }

  async delete(tenantId: string, id: string) {
    const existing = await this.prisma.eventCalendar.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Event not found');
    await this.prisma.eventCalendar.update({ where: { id }, data: { deletedAt: new Date() } });
    return { deleted: true };
  }

  async getUpcomingEvents(tenantId: string, daysAhead: number = 30) {
    const now = new Date();
    const future = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

    return this.prisma.eventCalendar.findMany({
      where: {
        tenantId,
        deletedAt: null,
        eventDate: { gte: now, lte: future },
      },
      include: {
        relatedEmployee: { select: { id: true, employeeId: true, fullName: true, email: true } },
      },
      orderBy: { eventDate: 'asc' },
    });
  }

  // ==================== REMINDER / ALARM ====================

  /**
   * BR-03: Kirim pengingat in-app ke karyawan terkait event kalendar
   * yang jatuh tempo hari ini sesuai reminderDaysAhead.
   *
   * Dedup: notifikasi hanya dibuat sekali per hari per (eventId, reminderDay).
   * Tidak melempar error bila notifikasi gagal (best-effort).
   */
  async sendReminders(tenantId: string): Promise<{ sent: number }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const horizon = new Date(today);
    horizon.setDate(horizon.getDate() + 30); // 30 hari ke depan cukup untuk reminderDaysAhead

    // Ambil semua event yang belum dihapus dan jatuh tempo dalam 30 hari ke depan.
    // Cakupan 30 hari cukup untuk menangkap semua reminderDaysAhead (umumnya 1,3,7).
    const upcoming = await this.prisma.eventCalendar.findMany({
      where: {
        tenantId,
        deletedAt: null,
        eventDate: { gte: today, lte: horizon },
        relatedEmployeeId: { not: null },
      },
      include: {
        relatedEmployee: { select: { id: true, employeeId: true, fullName: true, email: true } },
      },
      orderBy: { eventDate: 'asc' },
    });

    let sent = 0;
    for (const ev of upcoming) {
      const reminderDays: number[] = Array.isArray(ev.reminderDaysAhead)
        ? ev.reminderDaysAhead.filter((d): d is number => typeof d === 'number')
        : [];

      for (const reminderDay of reminderDays) {
        // Hitung hari hingga event: hari 0 = hari ini, 1 = besok, dst.
        const diffMs = ev.eventDate.getTime() - today.getTime();
        const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        // Hanya kirim notifikasi bila today cocok dengan reminderDaysAhead
        if (daysUntil !== reminderDay) continue;

        // Dedup: cek apakah notifikasi untuk (eventId, reminderDay) sudah dibuat hari ini.
        // CATATAN: path Prisma JSON hanya boleh satu segmen per filter — path dua segmen
        // ['eventId','reminderDay'] mencoba meng-index ke dalam nilai string eventId dan
        // selalu NULL di Postgres (terbukti lewat E2E). Gunakan AND dua filter path tunggal.
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const existing = await this.prisma.notification.findFirst({
          where: {
            tenantId,
            templateKey: 'event-calendar.reminder',
            createdAt: { gte: today, lt: tomorrow },
            AND: [
              { payload: { path: ['eventId'], equals: ev.id } },
              { payload: { path: ['reminderDay'], equals: reminderDay } },
            ],
          },
          select: { id: true },
        });
        if (existing) continue;

        const employee = ev.relatedEmployee;
        const title = `Pengingat: ${ev.title}`;
        const body = `Acara "${ev.title}" akan berlangsung pada ${ev.eventDate.toISOString().slice(0, 10)} (${reminderDay} hari lagi).`;

        // Resolve userId dari employee untuk notifikasi in-app (FK ke User)
        let userId: string | undefined;
        if (employee) {
          const user = await this.prisma.user.findFirst({
            where: { employeeId: employee.id, tenantId, deletedAt: null },
            select: { id: true },
          });
          userId = user?.id;
        }

        try {
          await this.notifications.send({
            tenantId,
            userId,
            employeeId: employee?.id,
            channel: 'IN_APP',
            templateKey: 'event-calendar.reminder',
            title,
            body,
            payload: {
              eventId: ev.id,
              reminderDay,
              eventDate: ev.eventDate.toISOString(),
              title: ev.title,
              type: ev.type,
            },
          });
          sent += 1;

          // Kirim email reminder ke karyawan (best-effort, tanpa menggagalkan alur in-app).
          // MailService menggunakan LOG driver bila SMTP_HOST tidak diatur,
          // sehingga di development/CI tidak akan gagal.
          if (this.mail && employee?.email) {
            try {
              await this.mail.sendMail({
                to: employee.email,
                subject: title,
                text: body,
                html: `
                  <p>Halo ${employee.fullName},</p>
                  <p>${body}</p>
                  <p><strong>Acara:</strong> ${ev.title}</p>
                  <p><strong>Tanggal:</strong> ${ev.eventDate.toISOString().slice(0, 10)}</p>
                  <p><strong>Pengingat:</strong> ${reminderDay} hari lagi</p>
                  ${ev.description ? `<p><strong>Deskripsi:</strong> ${ev.description}</p>` : ''}
                  <p>Salam,<br/>Flexy HRMS</p>
                `,
              });
            } catch (mailErr) {
              this.logger.warn(
                `Gagal kirim email pengingat event ${ev.id} (reminder ${reminderDay}): ${(mailErr as Error).message}`,
              );
            }
          }
        } catch (err) {
          this.logger.warn(
            `Gagal kirim pengingat event ${ev.id} (reminder ${reminderDay}): ${(err as Error).message}`,
          );
        }
      }
    }

    if (sent > 0) {
      this.logger.log(`Pengingat event kalendar terkirim: ${sent} notifikasi`);
    }
    return { sent };
  }
}