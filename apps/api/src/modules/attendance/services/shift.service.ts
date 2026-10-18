import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { ANNUAL_LEAVE_CODES } from '@modules/shared/utils/wage-base.util';
import { CreateShiftDto } from '../dto/create-shift.dto';
import { CreateRosterDto } from '../dto/create-roster.dto';
import { RosterEntryDto } from '../dto/roster-entry.dto';
import { ShiftSwapDto } from '../dto/shift-swap.dto';
import { CreateHolidayDto } from '../dto/create-holiday.dto';
import { RosterEntryStatus, RosterStatus, Prisma } from '@prisma/client';
import { NotificationService } from '@modules/shared/notification/notification.service';

@Injectable()
export class ShiftService {
  constructor(
    public readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  async createShift(tenantId: string, dto: CreateShiftDto) {
    const existing = await this.prisma.shift.findFirst({
      where: { tenantId, code: dto.code },
    });

    if (existing) {
      throw new ConflictException('Shift code already exists');
    }

    return this.prisma.shift.create({
      data: { tenantId, ...dto },
    });
  }

  async findAllShifts(tenantId: string) {
    return this.prisma.shift.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  async findOneShift(tenantId: string, id: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id, tenantId, deletedAt: null },
    });

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    return shift;
  }

  async updateShift(tenantId: string, id: string, dto: Partial<CreateShiftDto>) {
    await this.findOneShift(tenantId, id);

    return this.prisma.shift.update({
      where: { id },
      data: dto,
    });
  }

  async deleteShift(tenantId: string, id: string) {
    await this.findOneShift(tenantId, id);

    return this.prisma.shift.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'INACTIVE' as any },
    });
  }

  async createRoster(tenantId: string, dto: CreateRosterDto) {
    return this.prisma.roster.create({
      data: {
        tenantId,
        name: dto.name,
        description: dto.description,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        rotationPattern: dto.rotationPattern,
      },
    });
  }

  async findAllRosters(tenantId: string) {
    return this.prisma.roster.findMany({
      where: { tenantId, deletedAt: null },
      include: { _count: { select: { entries: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOneRoster(tenantId: string, id: string) {
    const roster = await this.prisma.roster.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        entries: {
          include: {
            employee: { select: { id: true, employeeId: true, fullName: true } },
            shift: true,
          },
          orderBy: { date: 'asc' },
        },
      },
    });

    if (!roster) {
      throw new NotFoundException('Roster not found');
    }

    return roster;
  }

  async addRosterEntries(tenantId: string, rosterId: string, dto: RosterEntryDto) {
    await this.findOneRoster(tenantId, rosterId);

    const created: any[] = [];

    for (const entry of dto.entries) {
      const date = new Date(entry.date);
      date.setHours(0, 0, 0, 0);

      try {
        const record = await this.prisma.rosterEntry.create({
          data: {
            rosterId,
            employeeId: entry.employeeId,
            shiftId: entry.shiftId,
            date,
          },
          include: {
            employee: { select: { id: true, employeeId: true, fullName: true } },
            shift: true,
          },
        });
        created.push(record);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictException(`Entry already exists for employee ${entry.employeeId} on ${entry.date}`);
        }
        throw err;
      }
    }

    return created;
  }

  async requestShiftSwap(tenantId: string, rosterEntryId: string, employeeId: string, dto: ShiftSwapDto) {
    const entry = await this.prisma.rosterEntry.findFirst({
      where: { id: rosterEntryId, employeeId, status: RosterEntryStatus.SCHEDULED },
      include: { shift: true, employee: { select: { id: true, fullName: true } }, roster: true },
    });

    if (!entry) {
      throw new NotFoundException('Roster entry not found or already modified');
    }

    if (dto.targetEmployeeId === employeeId) {
      throw new BadRequestException('Tidak dapat tukar shift dengan diri sendiri');
    }

    const targetEntry = await this.prisma.rosterEntry.findUnique({
      where: { employeeId_date: { employeeId: dto.targetEmployeeId, date: entry.date } },
      include: { shift: true, employee: { select: { id: true, fullName: true } } },
    });

    if (!targetEntry) {
      throw new BadRequestException('Target employee has no shift scheduled on this date');
    }
    if (targetEntry.status !== RosterEntryStatus.SCHEDULED) {
      throw new ConflictException('Jadwal target sedang dalam proses perubahan');
    }
    if (targetEntry.rosterId !== entry.rosterId) {
      throw new BadRequestException('Karyawan target berada di roster berbeda');
    }
    const rosterId = (entry as any).rosterId ?? targetEntry.rosterId;

    const dateStr = entry.date.toISOString().slice(0, 10);
    const swapPairKey = [entry.id, targetEntry.id].sort().join(':');
    const existing = await (this.prisma as any).shiftSwapRequest.findUnique({
      where: { swapPairKey },
    });
    if (existing && ['PENDING', 'TARGET_APPROVED'].includes(existing.status)) {
      throw new ConflictException('Sudah ada permintaan tukar shift yang aktif untuk pasangan jadwal ini');
    }

    const request = await (this.prisma as any).shiftSwapRequest.create({
      data: {
        tenantId,
        rosterId,
        requesterEntryId: entry.id,
        targetEntryId: targetEntry.id,
        requesterId: employeeId,
        targetEmployeeId: dto.targetEmployeeId,
        date: entry.date,
        reason: dto.reason,
        status: 'PENDING',
        swapPairKey,
      },
      include: {
        requesterEntry: { include: { shift: true } },
        targetEntry: { include: { shift: true } },
        requester: { select: { id: true, fullName: true } },
        targetEmployee: { select: { id: true, fullName: true } },
      },
    });

    await this.prisma.rosterEntry.update({
      where: { id: entry.id },
      data: { status: RosterEntryStatus.SWAP_REQUESTED },
    });
    await this.prisma.rosterEntry.update({
      where: { id: targetEntry.id },
      data: { status: RosterEntryStatus.SWAP_REQUESTED },
    });

    // Notifikasi ke target: permintaan persetujuan tukar shift (best-effort).
    await this.notifyEmployee(
      tenantId,
      dto.targetEmployeeId,
      'shift.swap.target_request',
      'Permintaan tukar shift',
      `${entry.employee?.fullName ?? 'Rekan'} mengajak tukar shift ${entry.shift?.name ?? ''} pada ${dateStr}` +
        `${dto.reason ? ` — "${dto.reason}"` : ''}. Setujui/tolak dari halaman roster.`,
      { rosterId, swapRequestId: request.id, date: dateStr },
    );

    return request;
  }

  /**
   * Tahap 1: karyawan target menyetujui/menolak ajakan tukar shift.
   * Target APPROVE -> status TARGET_APPROVED + notifikasi pemohon;
   * Target REJECT -> status REJECTED + kedua entry kembali SCHEDULED.
   */
  async decideSwapAsTarget(tenantId: string, swapRequestId: string, targetEmployeeId: string, approve: boolean) {
    const request = await this.requirePendingForTarget(tenantId, swapRequestId, targetEmployeeId);
    const dateStr = request.date.toISOString().slice(0, 10);

    if (!approve) {
      await this.revertSwapPair(request);
      const rejected = await (this.prisma as any).shiftSwapRequest.update({
        where: { id: request.id },
        data: { status: 'REJECTED', decidedAt: new Date(), decidedById: targetEmployeeId },
      });
      await this.notifyEmployee(
        tenantId, request.requesterId, 'shift.swap.target_rejected', 'Tukar shift ditolak target',
        `${request.targetEmployee?.fullName ?? 'Target'} menolak ajakan tukar shift pada ${dateStr}.`,
        { rosterId: request.rosterId, swapRequestId: request.id, date: dateStr },
      );
      return rejected;
    }

    const approved = await (this.prisma as any).shiftSwapRequest.update({
      where: { id: request.id },
      data: { status: 'TARGET_APPROVED', decidedById: targetEmployeeId },
    });
    await this.notifyEmployee(
      tenantId, request.requesterId, 'shift.swap.target_approved', 'Tukar shift disetujui target',
      `${request.targetEmployee?.fullName ?? 'Target'} menyetujui ajakan tukar shift pada ${dateStr} — menunggu persetujuan HR.`,
      { rosterId: request.rosterId, swapRequestId: request.id, date: dateStr },
    );
    return approved;
  }

  /**
   * Tahap 2 (HR/admin): APPROVE menukar shiftId kedua entry secara atomic
   * (status -> SWAPPED) + notifikasi kedua belah pihak; REJECT mengembalikan
   * kedua entry ke SCHEDULED + notifikasi.
   */
  async decideSwapAsHr(tenantId: string, swapRequestId: string, approverId: string, approve: boolean) {
    const request = await (this.prisma as any).shiftSwapRequest.findFirst({
      where: { id: swapRequestId, tenantId },
      include: {
        requester: { select: { id: true, fullName: true } },
        targetEmployee: { select: { id: true, fullName: true } },
      },
    });
    if (!request) throw new NotFoundException('Permintaan tukar shift tidak ditemukan');
    if (request.status !== 'TARGET_APPROVED') {
      throw new BadRequestException('Hanya permintaan yang sudah disetujui target yang dapat diputuskan HR');
    }
    const dateStr = request.date.toISOString().slice(0, 10);

    if (!approve) {
      await this.revertSwapPair(request);
      const rejected = await (this.prisma as any).shiftSwapRequest.update({
        where: { id: request.id },
        data: { status: 'REJECTED', decidedAt: new Date(), decidedById: approverId },
      });
      await this.notifySwapParties(tenantId, request, dateStr, false);
      return rejected;
    }

    const from = await this.prisma.rosterEntry.findUnique({ where: { id: request.requesterEntryId } });
    const to = await this.prisma.rosterEntry.findUnique({ where: { id: request.targetEntryId } });
    if (!from || !to || from.status !== RosterEntryStatus.SWAP_REQUESTED || to.status !== RosterEntryStatus.SWAP_REQUESTED) {
      throw new ConflictException('Salah satu jadwal sudah berubah — permintaan tidak dapat dieksekusi');
    }

    await this.prisma.$transaction([
      this.prisma.rosterEntry.update({
        where: { id: from.id },
        data: { shiftId: to.shiftId, status: RosterEntryStatus.SWAPPED },
      }),
      this.prisma.rosterEntry.update({
        where: { id: to.id },
        data: { shiftId: from.shiftId, status: RosterEntryStatus.SWAPPED },
      }),
      (this.prisma as any).shiftSwapRequest.update({
        where: { id: request.id },
        data: { status: 'APPROVED', decidedAt: new Date(), decidedById: approverId },
      }),
    ]);

    const final = await (this.prisma as any).shiftSwapRequest.findUnique({ where: { id: request.id } });
    await this.notifySwapParties(tenantId, request, dateStr, true);
    return final;
  }

  /** Pembatalan oleh pemohon selagi PENDING (entry kembali SCHEDULED). */
  async cancelSwapRequest(tenantId: string, swapRequestId: string, requesterId: string) {
    const request = await (this.prisma as any).shiftSwapRequest.findFirst({
      where: { id: swapRequestId, tenantId, requesterId },
    });
    if (!request) throw new NotFoundException('Permintaan tukar shift tidak ditemukan');
    if (request.status !== 'PENDING') {
      throw new BadRequestException('Hanya permintaan PENDING yang dapat dibatalkan');
    }
    await this.revertSwapPair(request);
    return (this.prisma as any).shiftSwapRequest.update({
      where: { id: request.id },
      data: { status: 'CANCELLED', decidedAt: new Date(), decidedById: requesterId },
    });
  }

  async listSwapRequests(tenantId: string, query: { status?: string; employeeId?: string; rosterId?: string }) {
    const where: any = { tenantId };
    if (query.status) where.status = query.status;
    if (query.rosterId) where.rosterId = query.rosterId;
    if (query.employeeId) where.OR = [{ requesterId: query.employeeId }, { targetEmployeeId: query.employeeId }];
    return (this.prisma as any).shiftSwapRequest.findMany({
      where,
      include: {
        requesterEntry: { include: { shift: true } },
        targetEntry: { include: { shift: true } },
        requester: { select: { id: true, fullName: true, employeeId: true } },
        targetEmployee: { select: { id: true, fullName: true, employeeId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async requirePendingForTarget(tenantId: string, swapRequestId: string, targetEmployeeId: string) {
    const request = await (this.prisma as any).shiftSwapRequest.findFirst({
      where: { id: swapRequestId, tenantId, targetEmployeeId },
      include: {
        requester: { select: { id: true, fullName: true } },
        targetEmployee: { select: { id: true, fullName: true } },
      },
    });
    if (!request) throw new NotFoundException('Permintaan tukar shift tidak ditemukan');
    if (request.status !== 'PENDING') {
      throw new BadRequestException('Permintaan sudah diproses');
    }
    return request;
  }

  private async revertSwapPair(request: { requesterEntryId: string; targetEntryId: string }) {
    await this.prisma.rosterEntry.updateMany({
      where: { id: { in: [request.requesterEntryId, request.targetEntryId] }, status: RosterEntryStatus.SWAP_REQUESTED },
      data: { status: RosterEntryStatus.SCHEDULED },
    });
  }

  private async notifySwapParties(tenantId: string, request: any, dateStr: string, approved: boolean) {
    const msg = approved
      ? `Tukar shift pada ${dateStr} disetujui HR — jadwal Anda telah diperbarui.`
      : `Tukar shift pada ${dateStr} ditolak HR — jadwal kembali seperti semula.`;
    const key = approved ? 'shift.swap.hr_approved' : 'shift.swap.hr_rejected';
    const title = approved ? 'Tukar shift disetujui' : 'Tukar shift ditolak';
    await this.notifyEmployee(tenantId, request.requesterId, key, title, msg, {
      rosterId: request.rosterId, swapRequestId: request.id, date: dateStr,
    });
    await this.notifyEmployee(tenantId, request.targetEmployeeId, key, title, msg, {
      rosterId: request.rosterId, swapRequestId: request.id, date: dateStr,
    });
  }

  async createHoliday(tenantId: string, dto: CreateHolidayDto) {
    const date = new Date(dto.date);
    date.setHours(0, 0, 0, 0);

    const existing = await this.prisma.holidayCalendar.findUnique({
      where: { tenantId_date_entityId: { tenantId, date, entityId: dto.entityId || '00000000-0000-0000-0000-000000000000' } },
    });

    if (existing) {
      throw new ConflictException('Holiday already exists for this date');
    }

    const created = await this.prisma.holidayCalendar.create({
      data: {
        tenantId,
        name: dto.name,
        date,
        type: dto.type,
        isRecurring: dto.isRecurring ?? false,
        description: dto.description,
        entityId: dto.entityId,
      },
    });

    // SKB cuti bersama = bagian dari cuti tahunan: potong 1 hari dari
    // saldo cuti tahunan (AL/CT per tenant) tiap karyawan aktif. Tanpa baris
    // saldo -> dilewati dan dilaporkan (tidak dibuatkan diam-diam).
    let deducted = 0;
    let skipped = 0;
    if ((dto.type as string) === 'COLLECTIVE') {
      const annualType = await this.prisma.leaveType.findFirst({
        where: { tenantId, code: { in: ANNUAL_LEAVE_CODES }, isActive: true },
      });
      if (annualType) {
        const year = date.getFullYear();
        const employees = await this.prisma.employee.findMany({
          where: { tenantId, deletedAt: null, status: 'ACTIVE' as any },
          select: { id: true },
        });

        for (const emp of employees) {
          const balance = await this.prisma.leaveBalance.findUnique({
            where: {
              employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: annualType.id, year },
            },
          });
          if (!balance) {
            skipped++;
            continue;
          }
          await this.prisma.leaveBalance.update({
            where: { id: balance.id },
            data: { totalUsed: { increment: 1 } },
          });
          deducted++;
        }
      }
    }

    return { holiday: created, collectiveDeduction: { deducted, skipped } };
  }

  /**
   * R3: Generate shift schedule for a roster (auto-rotating).
   * Pola: rotate, fixed, flex, 2shift (jam 06:00-14:00 & 14:00-22:00).
   */
  async generateShiftSchedule(
    tenantId: string,
    dto: {
      rosterId: string;
      startDate: string;
      endDate: string;
      pattern: 'rotate' | 'fixed' | 'flex' | '2shift';
      shiftId?: string;
      rotationDays?: number;
      employeeIds?: string[];
    },
  ) {
    const roster = await this.prisma.roster.findFirst({
      where: { id: dto.rosterId, tenantId, deletedAt: null },
    });
    if (!roster) throw new NotFoundException('Roster not found');

    const shift = dto.shiftId
      ? await this.prisma.shift.findFirst({ where: { id: dto.shiftId, tenantId, deletedAt: null } })
      : null;
    if (!shift && dto.pattern !== 'fixed') throw new BadRequestException('shiftId wajib diisi apabila pattern !== fixed');

    let eveningShift: { id: string; name: string } | null = null;
    if (dto.pattern === '2shift' && shift) {
      const isMorning = (shift.startTime ?? '').startsWith('06');
      eveningShift = await this.prisma.shift.findFirst({
        where: { tenantId, deletedAt: null, id: { not: shift.id }, startTime: { startsWith: isMorning ? '14' : '06' } },
        select: { id: true, name: true },
      });
    }

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (end < start) throw new BadRequestException('endDate < startDate');

    const days: Date[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      days.push(new Date(d));
    }

    const employees = dto.employeeIds?.length
      ? await this.prisma.employee.findMany({
          where: { tenantId, id: { in: dto.employeeIds }, status: 'ACTIVE', deletedAt: null },
          select: { id: true, employeeId: true, fullName: true },
        })
      : await this.prisma.employee.findMany({
          where: { tenantId, status: 'ACTIVE', deletedAt: null },
          select: { id: true, employeeId: true, fullName: true },
        });
    if (!employees.length) throw new BadRequestException('Tidak ada karyawan aktif untuk dijadwalkan');

    const rotationDays = dto.rotationDays && dto.rotationDays > 0 ? Math.floor(dto.rotationDays) : 1;
    const created: { employeeId: string; date: string; shiftId: string; shiftName: string }[] = [];
    const skipped: { employeeId: string; date: string; reason: string }[] = [];

    for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
      const date = days[dayIdx];
      const dateStr = this.toDateOnly(date);
      const dateValue = new Date(`${dateStr}T00:00:00`);
      const blockIdx = Math.floor(dayIdx / rotationDays);

      for (let empIdx = 0; empIdx < employees.length; empIdx++) {
        const emp = employees[empIdx];
        const shiftId = this.resolveShift(shift, eveningShift, date, dto.pattern, blockIdx + empIdx);
        if (!shiftId) continue;

        const clash = await this.prisma.rosterEntry.findUnique({
          where: { employeeId_date: { employeeId: emp.id, date: dateValue } },
        });
        if (clash) {
          skipped.push({ employeeId: emp.id, date: dateStr, reason: 'Sudah ada jadwal pada tanggal ini' });
          continue;
        }

        try {
          await this.prisma.rosterEntry.create({
            data: { rosterId: roster.id, employeeId: emp.id, date: dateValue, shiftId, status: RosterEntryStatus.SCHEDULED },
          });
          const shiftName = shiftId === shift?.id ? (shift?.name ?? '') : (eveningShift?.name ?? shift?.name ?? '');
          created.push({ employeeId: emp.id, date: dateStr, shiftId, shiftName });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            skipped.push({ employeeId: emp.id, date: dateStr, reason: 'Duplikat jadwal (unique constraint)' });
            continue;
          }
          throw err;
        }
      }
    }

    return { rosterId: roster.id, pattern: dto.pattern, generated: created.length, skipped: skipped.length, entries: created, skippedEntries: skipped };
  }

  private resolveShift(
    shift: { id: string; startTime?: string | null } | null,
    eveningShift: { id: string } | null,
    date: Date,
    pattern: string,
    rotationIndex: number,
  ): string | null {
    if (pattern === 'fixed') return shift?.id ?? null;
    if (!shift) return null;

    if (pattern === 'rotate') {
      if (eveningShift && rotationIndex % 2 === 1) return eveningShift.id;
      return shift.id;
    }

    if (pattern === 'flex') {
      const dow = date.getDay();
      if (dow === 0 || dow === 6) return null;
      return shift.id;
    }

    if (pattern === '2shift') {
      const isMorningShift = (shift.startTime ?? '').startsWith('06');
      const morningId = isMorningShift ? shift.id : (eveningShift?.id ?? shift.id);
      const eveningId = isMorningShift ? (eveningShift?.id ?? shift.id) : shift.id;
      return rotationIndex % 2 === 0 ? morningId : eveningId;
    }

    return shift.id;
  }

  private toDateOnly(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /** Notifikasi best-effort ke karyawan: in-app + ESS (+push otomatis via NotificationService). */
  private async notifyEmployee(
    tenantId: string,
    employeeId: string | null | undefined,
    templateKey: string,
    title: string,
    body: string,
    payload?: Record<string, any>,
  ): Promise<void> {
    if (!employeeId) return;
    try {
      const user = await this.prisma.user.findFirst({
        where: { employeeId, tenantId, deletedAt: null },
        select: { id: true },
      });
      await this.notifications.send({
        tenantId,
        userId: user?.id,
        employeeId,
        channel: 'IN_APP',
        templateKey,
        title,
        body,
        payload,
      });
    } catch {
      // notifikasi best-effort: tidak boleh menggagalkan operasi utama
    }
  }

  async findHolidays(tenantId: string, year?: number, entityId?: string) {
    const where: Prisma.HolidayCalendarWhereInput = { tenantId };

    if (year) {
      const startOfYear = new Date(year, 0, 1);
      const endOfYear = new Date(year, 11, 31, 23, 59, 59, 999);
      where.date = { gte: startOfYear, lte: endOfYear };
    }

    if (entityId) {
      where.entityId = entityId;
    }

    return this.prisma.holidayCalendar.findMany({
      where,
      orderBy: { date: 'asc' },
    });
  }

  /** Employee self-service: ambil jadwal shift karyawan per tanggal (untuk UI ESS). */
  async getEmployeeSchedule(
    tenantId: string,
    employeeId: string,
    startDate: Date,
    endDate: Date,
  ) {
    const entries = await this.prisma.rosterEntry.findMany({
      where: {
        employeeId,
        roster: { tenantId, status: RosterStatus.PUBLISHED, isPublished: true },
        date: { gte: new Date(startDate.setHours(0,0,0,0)), lte: new Date(endDate.setHours(23,59,59,999)) },
      },
      include: {
        shift: true,
        roster: { select: { id: true, name: true } },
      },
      orderBy: { date: 'asc' },
    });

    return entries.map((e) => ({
      rosterId: e.rosterId,
      rosterName: e.roster.name,
      date: e.date,
      shiftId: e.shiftId,
      shiftName: e.shift.name,
      shiftStartTime: e.shift.startTime,
      shiftEndTime: e.shift.endTime,
      entityId: undefined,
    }));
  }

  /** Cek konflik jadwal: karyawan sudah punya shift lain di tanggal yang sama. */
  async hasShiftConflict(tenantId: string, employeeId: string, date: Date) {
    const entry = await this.prisma.rosterEntry.findUnique({
      where: { employeeId_date: { employeeId, date: new Date(date.setHours(0,0,0,0)) } },
    });
    return !!entry;
  }

  /** Sinkronisasi attendance dari roster: buat/refresh attendance record dari roster entry terjadwal. */
  async syncAttendanceFromRoster(
    tenantId: string,
    rosterId: string,
    date: Date,
    employeeId?: string,
  ) {
    const where: any = { rosterId, date: new Date(date.setHours(0,0,0,0)) };
    if (employeeId) where.employeeId = employeeId;

    const entry = await this.prisma.rosterEntry.findFirst({
      where,
      include: { shift: true, employee: { select: { fullName: true } } },
    });

    if (!entry) {
      if (employeeId) {
        return { found: false, record: null, employeeId };
      }
      throw new NotFoundException('No roster entry found for the given criteria');
    }

    const shiftStart = `${entry.shift.startTime}`;
    const shiftEnd = `${entry.shift.endTime}`;

    const record = await this.prisma.attendanceRecord.upsert({
      where: { employeeId_date: { employeeId: entry.employeeId, date: new Date(date.setHours(0,0,0,0)) } },
      create: {
        tenantId,
        employeeId: entry.employeeId,
        date: new Date(date.setHours(0,0,0,0)),
        clockIn: null,
        clockOut: null,
        shiftId: entry.shiftId,
        status: 'PRESENT' as any,
        notes: `Auto-sync roster ${entry.shift.name} (${shiftStart}-${shiftEnd})`,
      },
      update: {
        shiftId: entry.shiftId,
        notes: `Auto-sync roster ${entry.shift.name} (${shiftStart}-${shiftEnd})`,
      },
    });

    return { found: true, record, employeeId: entry.employeeId };
  }

  /** Ambil swap request yang sedang kosong (pending/target_approved) untuk dua employee tertentu. */
  async getActiveSwapForPair(
    tenantId: string,
    employeeIdA: string,
    employeeIdB: string,
    date: Date,
  ) {
    const start = new Date(date.setHours(0,0,0,0));
    const end = new Date(date.setHours(23,59,59,999));
    return (this.prisma as any).shiftSwapRequest.findFirst({
      where: {
        tenantId,
        date: { gte: start, lte: end },
        OR: [
          { AND: [{ requesterId: employeeIdA }, { targetEmployeeId: employeeIdB }] },
          { AND: [{ requesterId: employeeIdB }, { targetEmployeeId: employeeIdA }] },
        ],
      },
      include: {
        requesterEntry: { include: { shift: true } },
        targetEntry: { include: { shift: true } },
        requester: { select: { id: true, fullName: true } },
        targetEmployee: { select: { id: true, fullName: true } },
      },
    });
  }

  /**
   * Roster lifecycle: DRAFT/ACTIVE -> PUBLISHED. Sekali publish, roster
   * di-broadcast ke semua karyawan terjadwal (best-effort) dengan ringkasan
   * rentang tanggal; notifikasi individual ESS dikirim agar roster terlihat
   * di aplikasi karyawan.
   */
  async publishRoster(tenantId: string, rosterId: string, publisherEmployeeId: string, notify = true) {
    const roster = await this.prisma.roster.findFirst({ where: { id: rosterId, tenantId, deletedAt: null } });
    if (!roster) throw new NotFoundException('Roster not found');
    if (roster.isPublished) {
      throw new ConflictException('Roster sudah dipublish sebelumnya');
    }

    const published = await this.prisma.roster.update({
      where: { id: rosterId },
      data: {
        status: 'PUBLISHED',
        isPublished: true,
        publishedAt: new Date(),
        publishedById: publisherEmployeeId,
      },
    });

    let notified = 0;
    if (notify) {
      const entries = await this.prisma.rosterEntry.findMany({
        where: { rosterId },
        select: { employeeId: true },
        distinct: ['employeeId'],
      });
      const start = roster.startDate.toISOString().slice(0, 10);
      const end = roster.endDate.toISOString().slice(0, 10);
      for (const e of entries) {
        await this.notifyEmployee(
          tenantId,
          e.employeeId,
          'roster.published',
          `Jadwal ${roster.name} dipublish`,
          `Jadwal kerja Anda periode ${start} s/d ${end} telah dipublish. Cek jadwal shift Anda.`,
          { rosterId, startDate: start, endDate: end },
        );
        notified += 1;
      }
    }

    return { roster: published, notified };
  }

  /** Batalkan publish (kembali ke ACTIVE, DRAFT bila belum pernah publish) — untuk koreksi HR. */
  async unpublishRoster(tenantId: string, rosterId: string) {
    const roster = await this.prisma.roster.findFirst({ where: { id: rosterId, tenantId, deletedAt: null } });
    if (!roster) throw new NotFoundException('Roster not found');
    if (!roster.isPublished) {
      throw new BadRequestException('Roster belum dipublish');
    }
    return this.prisma.roster.update({
      where: { id: rosterId },
      data: { status: 'ACTIVE', isPublished: false, publishedAt: null, publishedById: null },
    });
  }
}
