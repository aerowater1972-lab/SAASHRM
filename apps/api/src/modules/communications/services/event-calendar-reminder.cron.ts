import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '@common/prisma/prisma.service';
import { EventCalendarService } from './event-calendar.service';

/**
 * BR-03: Pengingat harian event kalendar (Talenta parity).
 *
 * Tiap hari pukul 08:00 WIB menjalankan sendReminders untuk tiap tenant.
 * Dedup per (eventId, reminderDay) per hari dilakukan di service,
 * sehingga aman dipanggil berulang.
 */
@Injectable()
export class EventCalendarReminderCron {
  private readonly logger = new Logger(EventCalendarReminderCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventCalendar: EventCalendarService,
  ) {}

  @Cron('0 8 * * *', { name: 'event-calendar-daily-reminders' })
  async handleReminders() {
    try {
      const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
      let total = 0;
      for (const t of tenants) {
        const res = await this.eventCalendar.sendReminders(t.id);
        total += res.sent;
      }
      if (total > 0) {
        this.logger.log(`Pengingat event kalendar terkirim: ${total} notifikasi`);
      }
    } catch (error) {
      this.logger.error(
        `Pengingat event kalendar gagal: ${(error as Error).message}`,
      );
    }
  }
}
