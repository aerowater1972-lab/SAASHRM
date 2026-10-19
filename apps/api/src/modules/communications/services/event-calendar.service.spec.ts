import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventType } from '@prisma/client';
import { EventCalendarService } from './event-calendar.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { NotificationService } from '@modules/shared/notification/notification.service';
import { MailService } from '@modules/integrations/services/mail.service';
import { CreateEventCalendarDto, UpdateEventCalendarDto } from '../dto/event-calendar.dto';

describe('EventCalendarService', () => {
  let service: EventCalendarService;
  let prisma: {
    eventCalendar: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    employee: { findFirst: jest.Mock };
    user: { findFirst: jest.Mock };
    notification: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  let notifications: { send: jest.Mock };
  let mail: { sendMail: jest.Mock };

  /** Midnight of "today" (matches service's daysUntil calculation). */
  function midnight(offsetDays = 0): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offsetDays);
    return d;
  }

  function makeEvent(overrides: Record<string, unknown> = {}) {
    return {
      id: 'evt-1',
      tenantId: 'tenant-1',
      title: 'Rapat Bulanan',
      description: 'Diskusi target kuartal',
      type: EventType.COMPANY_EVENT,
      eventDate: midnight(1),
      isRecurring: false,
      reminderDaysAhead: [1],
      relatedEmployeeId: 'emp-1',
      createdById: 'user-1',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      relatedEmployee: {
        id: 'emp-1',
        employeeId: 'EMP-001',
        fullName: 'Budi Santoso',
        email: 'budi@contoh.id',
      },
      ...overrides,
    };
  }

  beforeEach(() => {
    prisma = {
      eventCalendar: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue(makeEvent()),
        update: jest.fn().mockResolvedValue(makeEvent()),
      },
      employee: { findFirst: jest.fn().mockResolvedValue({ id: 'emp-1' }) },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }) },
      notification: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    notifications = { send: jest.fn().mockResolvedValue(undefined) };
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) };

    service = new EventCalendarService(
      prisma as unknown as PrismaService,
      notifications as unknown as NotificationService,
      mail as unknown as MailService,
    );
  });

  describe('sendReminders', () => {
    it('sends in-app notification and email when daysUntil matches a reminder day', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([makeEvent()]);

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 1 });
      expect(notifications.send).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 'tenant-1',
          userId: 'user-1',
          employeeId: 'emp-1',
          channel: 'IN_APP',
          templateKey: 'event-calendar.reminder',
          title: 'Pengingat: Rapat Bulanan',
          payload: expect.objectContaining({
            eventId: 'evt-1',
            reminderDay: 1,
            type: EventType.COMPANY_EVENT,
          }),
        }),
      );
      expect(mail.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'budi@contoh.id',
          subject: 'Pengingat: Rapat Bulanan',
          text: expect.stringContaining('Rapat Bulanan'),
          html: expect.stringContaining('Budi Santoso'),
        }),
      );
    });

    it('deduplicates: skips when a reminder notification already exists today', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([makeEvent()]);
      prisma.notification.findFirst.mockResolvedValue({ id: 'notif-1' });

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 0 });
      expect(prisma.notification.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            templateKey: 'event-calendar.reminder',
            // Dedup must use two single-segment JSON path filters (a nested
            // path like ['eventId','reminderDay'] never matches in Postgres).
            AND: [
              { payload: { path: ['eventId'], equals: 'evt-1' } },
              { payload: { path: ['reminderDay'], equals: 1 } },
            ],
          }),
        }),
      );
      expect(notifications.send).not.toHaveBeenCalled();
      expect(mail.sendMail).not.toHaveBeenCalled();
    });

    it('does not send when no reminder day matches daysUntil', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([
        makeEvent({ eventDate: midnight(10), reminderDaysAhead: [1, 3, 7] }),
      ]);

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 0 });
      expect(prisma.notification.findFirst).not.toHaveBeenCalled();
      expect(notifications.send).not.toHaveBeenCalled();
    });

    it('treats non-array reminderDaysAhead JSON as no reminders', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([
        makeEvent({ reminderDaysAhead: '[1,3]' as unknown as number[] }),
      ]);

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 0 });
      expect(notifications.send).not.toHaveBeenCalled();
    });

    it('ignores non-numeric entries in reminderDaysAhead', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([
        makeEvent({ reminderDaysAhead: [1, 'besok', null] as unknown as number[] }),
      ]);

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 1 });
    });

    it('still counts the reminder when email sending fails (best-effort)', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([makeEvent()]);
      mail.sendMail.mockRejectedValue(new Error('SMTP down'));

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 1 });
      expect(notifications.send).toHaveBeenCalledTimes(1);
    });

    it('does not send email when in-app notification fails', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([makeEvent()]);
      notifications.send.mockRejectedValue(new Error('boom'));

      const result = await service.sendReminders('tenant-1');

      expect(result).toEqual({ sent: 0 });
      expect(mail.sendMail).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('creates an event with normalized data', async () => {
      const dto: CreateEventCalendarDto = {
        title: 'Town Hall',
        description: 'Q4',
        type: EventType.COMPANY_EVENT,
        eventDate: midnight(5).toISOString(),
        isRecurring: false,
        reminderDaysAhead: [7, 1],
        relatedEmployeeId: 'emp-1',
      };

      await service.create('tenant-1', 'user-1', dto);

      expect(prisma.employee.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'emp-1', tenantId: 'tenant-1', deletedAt: null } }),
      );
      expect(prisma.eventCalendar.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: 'tenant-1',
            title: 'Town Hall',
            type: EventType.COMPANY_EVENT,
            eventDate: expect.any(Date),
            reminderDaysAhead: [7, 1],
            relatedEmployeeId: 'emp-1',
            createdById: 'user-1',
          }),
        }),
      );
    });

    it('defaults type to OTHER and applies defaults', async () => {
      const dto: CreateEventCalendarDto = { title: 'Libur', eventDate: midnight(9).toISOString() };

      await service.create('tenant-1', 'user-1', dto);

      expect(prisma.eventCalendar.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: EventType.OTHER,
            isRecurring: false,
            reminderDaysAhead: [],
            relatedEmployeeId: null,
          }),
        }),
      );
    });

    it('rejects when related employee is not found', async () => {
      prisma.employee.findFirst.mockResolvedValue(null);
      const dto: CreateEventCalendarDto = {
        title: 'Acara',
        eventDate: midnight(1).toISOString(),
        relatedEmployeeId: 'missing-emp',
      };

      await expect(service.create('tenant-1', 'user-1', dto)).rejects.toThrow(BadRequestException);
      expect(prisma.eventCalendar.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('throws NotFoundException for missing event', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(null);
      const dto: UpdateEventCalendarDto = { title: 'Baru' };

      await expect(service.update('tenant-1', 'missing', dto)).rejects.toThrow(NotFoundException);
    });

    it('updates only provided fields', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(makeEvent());
      const dto: UpdateEventCalendarDto = { title: 'Judul Baru', reminderDaysAhead: [3] };

      await service.update('tenant-1', 'evt-1', dto);

      expect(prisma.eventCalendar.update).toHaveBeenCalledWith({
        where: { id: 'evt-1' },
        data: { title: 'Judul Baru', reminderDaysAhead: [3] },
      });
    });

    it('rejects when new related employee is not found', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(makeEvent());
      prisma.employee.findFirst.mockResolvedValue(null);
      const dto: UpdateEventCalendarDto = { relatedEmployeeId: 'missing-emp' };

      await expect(service.update('tenant-1', 'evt-1', dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('delete', () => {
    it('soft-deletes the event', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(makeEvent());

      const result = await service.delete('tenant-1', 'evt-1');

      expect(result).toEqual({ deleted: true });
      expect(prisma.eventCalendar.update).toHaveBeenCalledWith({
        where: { id: 'evt-1' },
        data: { deletedAt: expect.any(Date) },
      });
    });

    it('throws NotFoundException for missing event', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(null);

      await expect(service.delete('tenant-1', 'missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('filters upcoming events and computes daysUntil / pagination', async () => {
      const ev = makeEvent({ eventDate: midnight(3) });
      prisma.eventCalendar.findMany.mockResolvedValue([ev]);
      prisma.eventCalendar.count.mockResolvedValue(1);

      const res = await service.findAll('tenant-1', { upcoming: 'true', page: '1', limit: '10' });

      expect(prisma.eventCalendar.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: 'tenant-1',
            deletedAt: null,
            eventDate: { gte: expect.any(Date) },
          }),
          skip: 0,
          take: 10,
        }),
      );
      expect(res.total).toBe(1);
      expect(res.totalPages).toBe(1);
      expect(res.items[0].daysUntil).toBe(3);
      expect(res.items[0].isUpcoming).toBe(true);
    });

    it('filters by type and employee', async () => {
      prisma.eventCalendar.findMany.mockResolvedValue([]);
      prisma.eventCalendar.count.mockResolvedValue(0);

      await service.findAll('tenant-1', { type: 'BIRTHDAY', employeeId: 'emp-1' });

      expect(prisma.eventCalendar.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: 'BIRTHDAY',
            relatedEmployeeId: 'emp-1',
          }),
        }),
      );
    });
  });

  describe('findById', () => {
    it('returns event with daysUntil', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(makeEvent({ eventDate: midnight(2) }));

      const event = await service.findById('tenant-1', 'evt-1');

      expect(event.daysUntil).toBe(2);
      expect(event.isUpcoming).toBe(true);
    });

    it('throws NotFoundException for missing event', async () => {
      prisma.eventCalendar.findFirst.mockResolvedValue(null);

      await expect(service.findById('tenant-1', 'missing')).rejects.toThrow(NotFoundException);
    });
  });
});



