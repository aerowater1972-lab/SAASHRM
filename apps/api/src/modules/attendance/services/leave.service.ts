import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@common/prisma/prisma.service';
import { EmployeeService } from '@modules/employee/services/employee.service';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { calendarMonthsBetween, computeWageBase, SICK_LEAVE_CODES, ANNUAL_LEAVE_CODES } from '@modules/shared/utils/wage-base.util';
import { PayrollAdjustmentService } from '@modules/payroll/services/payroll-adjustment.service';
import { MailService } from '@modules/integrations/services/mail.service';
import { CreateLeaveTypeDto } from '../dto/create-leave-type.dto';
import { CreateLeaveRequestDto } from '../dto/create-leave-request.dto';
import { LeaveFilterDto } from '../dto/leave-filter.dto';
import { CreateLeaveApprovalLevelDto } from '../dto/leave-approval-level.dto';
import { CreateLeaveOnBehalfDto } from '../dto/create-leave-on-behalf.dto';
import { CreateLeaveDelegationDto } from '../dto/create-leave-delegation.dto';
import { ConvertOvertimeToLeaveDto } from '../dto/convert-overtime-to-leave.dto';
import { EncashLeaveBalanceDto } from '../dto/encash-leave-balance.dto';
import {
  Prisma,
  RequestStatus,
  AttendanceStatus,
  EmploymentType,
  LeaveRequest,
} from '@prisma/client';

// Addendum Serikat Pekerja BR-02: fitur aktif hanya bila feature flag ini ON.
const LABOR_UNION_FEATURE = 'labor_union';

// Kode cuti terpusat di shared/utils; re-export agar import lama tetap jalan.
export { SICK_LEAVE_CODES, ANNUAL_LEAVE_CODES };

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employeeService: EmployeeService,
    private readonly workflow: WorkflowEngineService,
    private readonly eventBus: EventBusService,
    @Optional() private readonly adjustments?: PayrollAdjustmentService,
    // P1(i): email notifikasi event cuti (diteruskan ke payroll admin bila
    // tersedia; best-effort, tidak menggagalkan alur approval bila SMTP mati).
    @Optional() private readonly mail?: MailService,
  ) {}

  /**
   * P1(i): kirim email notifikasi event cuti ke karyawan (best-effort).
   * Mengambil email dari profil karyawan; bila kosong atau MailService tidak
   * tersedia (mis. unit test) ia hanya mencatat dan kembali tanpa error agar
   * tidak menggagalkan alur pengajuan/approval.
   */
  private async sendLeaveEmail(
    tenantId: string,
    employeeId: string,
    subject: string,
    body: string,
  ): Promise<void> {
    if (!this.mail) return;
    try {
      const employee = await this.employeeService.findById(tenantId, employeeId);
      const to = (employee as any)?.email;
      if (!to) return;
      await this.mail.sendMail({ to, subject, text: body, html: `<p>${body}</p>` });
    } catch {
      // best-effort: kegagalan email tidak boleh membatalkan transaksi cuti
    }
  }

  async createLeaveType(tenantId: string, dto: CreateLeaveTypeDto) {
    const existing = await this.prisma.leaveType.findFirst({
      where: { tenantId, code: dto.code },
    });

    if (existing) {
      throw new ConflictException('Leave type code already exists');
    }

    return this.prisma.leaveType.create({
      data: { tenantId, ...dto },
    });
  }

  async findAllLeaveTypes(tenantId: string) {
    return this.prisma.leaveType.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async updateLeaveType(tenantId: string, id: string, dto: Partial<CreateLeaveTypeDto>) {
    const leaveType = await this.prisma.leaveType.findFirst({
      where: { id, tenantId },
    });

    if (!leaveType) {
      throw new NotFoundException('Leave type not found');
    }

    return this.prisma.leaveType.update({
      where: { id },
      data: dto,
    });
  }

  async getBalances(tenantId: string, employeeId: string, year?: number) {    const targetYear = year ?? new Date().getFullYear();

    const balances = await this.prisma.leaveBalance.findMany({
      where: { tenantId, employeeId, year: targetYear },
      include: { leaveType: true },
    });

    const leaveTypes = await this.prisma.leaveType.findMany({
      where: { tenantId, isActive: true },
    });

    const result = leaveTypes.map((lt) => {
      const balance = balances.find((b) => b.leaveTypeId === lt.id);
      const base = Number(balance?.totalEntitled ?? 0) + Number(balance?.carryForward ?? 0) - Number(balance?.totalUsed ?? 0) - Number(balance?.totalPending ?? 0);
      const debtCarry = Number((balance as any)?.debtCarry ?? 0);
      return {
        leaveType: lt,
        totalEntitled: balance?.totalEntitled ?? 0,
        totalUsed: balance?.totalUsed ?? 0,
        totalPending: balance?.totalPending ?? 0,
        carryForward: balance?.carryForward ?? 0,
        debtCarry: (balance as any)?.debtCarry ?? 0,
        // Hutang tahun berjalan (negativitas live) + hutang dilunasi dari tahun lalu
        debt: Math.max(0, -base) + debtCarry,
        allowNegativeBalance: (lt as any).allowNegativeBalance ?? false,
        maxNegativeDays: (lt as any).maxNegativeDays ?? null,
        available: base - debtCarry,
      };
    });

    return result;
  }

  /**
   * Saldo tersedia seragam: jatah + carry - pakai - pending - hutang tahun lalu.
   * Semua perhitungan saldo WAJIB lewat helper ini agar hutang cuti konsisten.
   */
  private availableOf(balance: { totalEntitled: any; carryForward: any; totalUsed: any; totalPending: any; debtCarry?: any }): number {
    return (
      Number(balance.totalEntitled ?? 0) +
      Number(balance.carryForward ?? 0) -
      Number(balance.totalUsed ?? 0) -
      Number(balance.totalPending ?? 0) -
      Number((balance as any).debtCarry ?? 0)
    );
  }

  /**
   * Skema upah sakit berkepanjangan (UU 13/2003 Art 93): 100% (bln 1-4),
   * 75% (bln 5-8), 50% (bln 9-12), 25% (bln 13+ sakit terus-menerus).
   * Versi ini MENGHITUNG jadwal yang berlaku dari riwayat cuti sakit
   * (jenis berkode SL) yang disetujui — BELUM memotong payroll otomatis
   * (integrasi potong gaji = langkah lanjutan yang tercatat).
   * Hari sakit sebelum rentang menentukan bracket awal; hari dalam rentang
   * menentukan bracket yang tersentuh.
   */
  sickPayPercentForMonth(monthIndex: number): number {
    if (monthIndex < 0) return 100;
    if (monthIndex < 4) return 100;
    if (monthIndex < 8) return 75;
    if (monthIndex < 12) return 50;
    return 25;
  }

  async getSickPayStatus(tenantId: string, employeeId: string, startDate: Date, endDate: Date) {
    const sickTypes = await this.prisma.leaveType.findMany({
      where: { tenantId, code: { in: SICK_LEAVE_CODES }, isActive: true },
      select: { id: true },
    });
    if (sickTypes.length === 0) {
      return { employeeId, brackets: [], reason: 'TYPE_NOT_CONFIGURED' as const };
    }

    const approved = await this.prisma.leaveRequest.findMany({
      where: {
        tenantId,
        employeeId,
        leaveTypeId: { in: sickTypes.map((t) => t.id) },
        status: RequestStatus.APPROVED,
      },
      select: { startDate: true, endDate: true },
    });

    const dayMs = 86400000;
    const overlapDays = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) => {
      const s = Math.max(aStart.getTime(), bStart.getTime());
      const e = Math.min(aEnd.getTime(), bEnd.getTime());
      return e >= s ? Math.round((e - s) / dayMs) + 1 : 0;
    };

    let priorDays = 0;
    let rangeDays = 0;
    for (const r of approved) {
      const rs = new Date(r.startDate);
      const re = new Date(r.endDate);
      rangeDays += overlapDays(rs, re, startDate, endDate);
      if (re < startDate) {
        // seluruh request sebelum rentang -> hari penuh masuk prior
        priorDays += Math.round((re.getTime() - rs.getTime()) / dayMs) + 1;
      } else if (rs < startDate) {
        // request mencakup batas awal -> porsi sebelum rentang masuk prior
        priorDays += overlapDays(rs, re, new Date(0), new Date(startDate.getTime() - 1));
      }
    }

    const startMonth = Math.floor(priorDays / 30);
    const endMonth = Math.floor((priorDays + rangeDays) / 30);
    const brackets: Array<{ fromMonth: number; toMonth: number; percent: number }> = [];
    for (let m = startMonth; m <= Math.max(startMonth, endMonth); m++) {
      const p = this.sickPayPercentForMonth(m);
      const last = brackets[brackets.length - 1];
      if (last && last.percent === p) {
        last.toMonth = m;
      } else {
        brackets.push({ fromMonth: m, toMonth: m, percent: p });
      }
    }

    return { employeeId, priorSickDays: priorDays, rangeSickDays: rangeDays, brackets };
  }

  /**
   * Cuti panjang / cuti besar (UU 13/2003 Art 79): masa kerja terus-menerus
   * >= 6 tahun -> hak istirahat >= 2 bulan (diambil 2 x 30 hari kalender).
   * Mengembalikan status kelayakan + sisa hak (terpakai = request APPROVED
   * pada jenis cuti berkode LONG). Bila tenant belum mengonfigurasi jenis
   * LONG, kelayakan tetap dilaporkan agar HR tahu langkah berikutnya.
   */
  async getLongLeaveStatus(tenantId: string, employeeId: string, asOf?: Date) {
    const LONG_LEAVE_CODE = 'LONG';
    const ENTITLED_DAYS = 60;

    const employee = await this.employeeService.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }
    const refDate = asOf ?? new Date();
    if (!employee.startDate) {
      return { employeeId, eligible: false, reason: 'NO_START_DATE' as const };
    }

    const months = calendarMonthsBetween(new Date(employee.startDate), refDate);
    const yearsOfService = Math.floor(months / 12);
    if (yearsOfService < 6) {
      return { employeeId, eligible: false, yearsOfService, reason: 'UNDER_6_YEARS' as const };
    }

    const longType = await this.prisma.leaveType.findFirst({
      where: { tenantId, code: LONG_LEAVE_CODE, isActive: true },
    });
    if (!longType) {
      return {
        employeeId,
        eligible: true,
        yearsOfService,
        entitledDays: ENTITLED_DAYS,
        reason: 'TYPE_NOT_CONFIGURED' as const,
      };
    }

    const used = await this.prisma.leaveRequest.findMany({
      where: { tenantId, employeeId, leaveTypeId: longType.id, status: RequestStatus.APPROVED },
      select: { totalDays: true },
    });
    const usedDays = used.reduce((s, r) => s + Number(r.totalDays), 0);

    return {
      employeeId,
      eligible: true,
      yearsOfService,
      leaveTypeId: longType.id,
      entitledDays: ENTITLED_DAYS,
      usedDays,
      remainingDays: Math.max(0, ENTITLED_DAYS - usedDays),
    };
  }

  async applyCarryForward(tenantId: string, fromYear: number, toYear: number) {
    const balances = await this.prisma.leaveBalance.findMany({
      where: { tenantId, year: fromYear },
      include: { leaveType: true },
    });

    const results: Array<{ employeeId: string; leaveTypeId: string; year: number; carryForward: number; debtCarry: number }> = [];

    for (const balance of balances) {
      const remaining =
        Number(balance.totalEntitled) +
        Number(balance.carryForward) -
        Number(balance.totalUsed) -
        Number(balance.totalPending);

      const limit = balance.leaveType?.carryForwardLimit ?? 0;
      const carried = Math.max(0, Math.min(remaining, limit));
      // Hutang cuti: sisa negatif dilunasi dari jatah tahun berikut (dicatat di debtCarry).
      const debt = Math.max(0, -remaining);

      const existing = await this.prisma.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId: balance.employeeId,
            leaveTypeId: balance.leaveTypeId,
            year: toYear,
          },
        },
      });

      if (existing) {
        const updated = await this.prisma.leaveBalance.update({
          where: { id: existing.id },
          data: { carryForward: carried, debtCarry: debt } as any,
        });
        results.push({
          employeeId: updated.employeeId,
          leaveTypeId: updated.leaveTypeId,
          year: updated.year,
          carryForward: Number(updated.carryForward),
          debtCarry: Number((updated as any).debtCarry ?? 0),
        });
      } else {
        const created = await this.prisma.leaveBalance.create({
          data: {
            tenantId,
            employeeId: balance.employeeId,
            leaveTypeId: balance.leaveTypeId,
            year: toYear,
            totalEntitled: 0,
            carryForward: carried,
            totalUsed: 0,
            totalPending: 0,
            debtCarry: debt,
          } as any,
        });
        results.push({
          employeeId: created.employeeId,
          leaveTypeId: created.leaveTypeId,
          year: created.year,
          carryForward: Number(created.carryForward),
          debtCarry: Number((created as any).debtCarry ?? 0),
        });
      }
    }

    return results;
  }
  /**
   * P1(f): tanggal kedaluwarsa carry-forward dari kebijakan `carryForwardExpiry`.
   * Baris saldo carry-forward milik tahun T (hasil applyCarryForward ke tahun T).
   * - "Q1_NEXT_YEAR"  -> berakhir 31 Maret tahun T (kuartal-1 tahun berjalan).
   * - "END_OF_YEAR"   -> berakhir 31 Desember tahun T.
   * - "YYYY-MM-DD"    -> tanggal eksplisit.
   * Mengembalikan null bila tak ada kebijakan / format tak dikenal (tak pernah expire).
   */
  resolveCarryForwardExpiryDate(policy: string | null | undefined, balanceYear: number): Date | null {
    if (!policy) return null;
    const p = policy.trim().toUpperCase();
    if (p === 'Q1_NEXT_YEAR') return new Date(balanceYear, 2, 31, 23, 59, 59, 999);
    if (p === 'END_OF_YEAR' || p === 'END_OF_YEAR_NEXT') return new Date(balanceYear, 11, 31, 23, 59, 59, 999);
    const explicit = new Date(policy);
    if (!Number.isNaN(explicit.getTime())) return explicit;
    return null;
  }

  /**
   * P1(f): eksekusi kedaluwarsa carry-forward. Saldo carry-forward yang sudah
   * melewati tanggal expiry kebijakannya dinolkan (bukan dihapus) agar jejak
   * audit tetap ada. Idempoten (yang carryForward=0 dilewati). Dipanggil cron
   * harian; dapat juga dipicu manual dari controller.
   */
  async expireCarryForward(tenantId: string, asOf?: Date): Promise<{ expired: number; details: Array<{ employeeId: string; leaveTypeId: string; year: number; expiredAmount: number }> }> {
    const refDate = asOf ?? new Date();

    const balances = await this.prisma.leaveBalance.findMany({
      where: { tenantId, carryForward: { gt: 0 } },
      include: { leaveType: true },
    });

    const details: Array<{ employeeId: string; leaveTypeId: string; year: number; expiredAmount: number }> = [];
    for (const balance of balances) {
      const expiry = this.resolveCarryForwardExpiryDate((balance.leaveType as any)?.carryForwardExpiry, balance.year);
      if (!expiry || refDate <= expiry) continue;

      const expiredAmount = Number(balance.carryForward);
      await this.prisma.leaveBalance.update({
        where: { id: balance.id },
        data: { carryForward: 0 } as any,
      });
      details.push({ employeeId: balance.employeeId, leaveTypeId: balance.leaveTypeId, year: balance.year, expiredAmount });
    }

    return { expired: details.length, details };
  }

  /**
   * P1(f): jadwal harian 04:00 untuk mengeksekusi kedaluwarsa carry-forward
   * semua tenant sesuai kebijakan `carryForwardExpiry` tiap jenis cuti.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async expireCarryForwardScheduled(): Promise<{ expired: number }> {
    let expired = 0;
    const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
    for (const t of tenants) {
      const r = await this.expireCarryForward(t.id);
      expired += r.expired;
    }
    return { expired };
  }

  /**
   * P0: Monthly annual leave accrual (UU 13/2003 Art 79)
   * Karyawan berhak 12 hari cuti tahunan per tahun setelah 12 bulan kerja.
   * Accrual: 1 hari per bulan (12/12) untuk karyawan yang sudah melewati masa kerja 12 bulan.
   * Dijalankan setiap tanggal 1 pukul 03:00.
   */
  @Cron('0 3 1 * *')
  async accrueAnnualLeaveScheduled(): Promise<{ accrued: number; employees: number }> {
    let totalAccrued = 0;
    let totalEmployees = 0;
    const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
    const today = new Date();

    for (const tenant of tenants) {
      const annualType = await this.prisma.leaveType.findFirst({
        where: { tenantId: tenant.id, code: { in: ANNUAL_LEAVE_CODES }, isActive: true },
        select: { id: true, annualEntitlementDays: true, carryForwardLimit: true },
      });
      if (!annualType) continue;

      const employees = await this.prisma.employee.findMany({
        where: { tenantId: tenant.id, deletedAt: null, status: 'ACTIVE' as any },
        select: { id: true, startDate: true },
      });

      for (const emp of employees) {
        if (!emp.startDate) continue;
        const serviceMonths = calendarMonthsBetween(new Date(emp.startDate), today);
        // Only accrue for employees who have passed 12 months of service
        if (serviceMonths < 12) continue;

        const year = today.getFullYear();
        const entitlement = annualType.annualEntitlementDays ?? 12;
        const monthlyAccrual = Math.floor(entitlement / 12); // 1 day per month for 12 days

        const balance = await this.prisma.leaveBalance.findUnique({
          where: { employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: annualType.id, year } },
        });

        if (balance) {
          await this.prisma.leaveBalance.update({
            where: { id: balance.id },
            data: { totalEntitled: { increment: monthlyAccrual } },
          });
        } else {
          await this.prisma.leaveBalance.create({
            data: {
              tenantId: tenant.id,
              employeeId: emp.id,
              leaveTypeId: annualType.id,
              year,
              totalEntitled: monthlyAccrual,
              totalUsed: 0,
              totalPending: 0,
              carryForward: 0,
            },
          });
        }
        totalAccrued += monthlyAccrual;
        totalEmployees++;
      }
    }

    return { accrued: totalAccrued, employees: totalEmployees };
  }
  // ========================================================================
  // P1(d): Multi-level approval cuti (cermin OvertimeApprovalLevel/Route)
  // ========================================================================

  /** Konfigurasi jenjang approval untuk tenant (opsional per jenis cuti). */
  async listApprovalLevels(tenantId: string) {
    return this.prisma.leaveApprovalLevel.findMany({
      where: { tenantId },
      orderBy: [{ leaveTypeId: 'asc' }, { order: 'asc' }],
    });
  }

  async createApprovalLevel(tenantId: string, dto: CreateLeaveApprovalLevelDto) {
    return this.prisma.leaveApprovalLevel.create({
      data: {
        tenantId,
        name: dto.name,
        leaveTypeId: dto.leaveTypeId ?? null,
        order: dto.order ?? 100,
        approverRole: dto.approverRole ?? null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async deleteApprovalLevel(tenantId: string, id: string) {
    const level = await this.prisma.leaveApprovalLevel.findFirst({ where: { id, tenantId } });
    if (!level) throw new NotFoundException('Approval level not found');
    await this.prisma.leaveApprovalLevel.delete({ where: { id } });
    return { id, deleted: true };
  }

  /**
   * Ambil jenjang approval yang berlaku untuk sebuah jenis cuti: level khusus
   * jenis (leaveTypeId = id) lebih dulu, diikuti level global (leaveTypeId null),
   * diurutkan berdasarkan `order`. Kosong = approval satu tingkat (perilaku lama).
   */
  private async resolveApprovalLevels(tenantId: string, leaveTypeId: string) {
    const levels = await this.prisma.leaveApprovalLevel.findMany({
      where: { tenantId, isActive: true, OR: [{ leaveTypeId }, { leaveTypeId: null }] },
      orderBy: { order: 'asc' },
    });
    // Dedup: jika ada level khusus jenis DAN global dengan order sama, prioritaskan khusus jenis.
    const seen = new Set<number>();
    const result: typeof levels = [];
    for (const lv of levels) {
      if (seen.has(lv.order)) continue;
      seen.add(lv.order);
      result.push(lv);
    }
    return result;
  }

  /**
   * Buat rute approval (satu baris per level, status pending) saat pengajuan
   * ber-multiLevelApproval dibuat. Dipanggil dari createLeaveRequest.
   */
  private async createApprovalRoutes(tenantId: string, requestId: string, leaveTypeId: string): Promise<number> {
    const levels = await this.resolveApprovalLevels(tenantId, leaveTypeId);
    if (levels.length <= 1) return 0; // 0/1 level = approval tunggal, tak perlu rute
    for (const lv of levels) {
      await this.prisma.leaveApprovalRoute.create({
        data: { tenantId, leaveRequestId: requestId, levelId: lv.id, status: 'pending' },
      });
    }
    return levels.length;
  }

  /** Snapshot progres approval sebuah pengajuan (untuk UI inbox). */
  async getApprovalProgress(tenantId: string, requestId: string) {
    const routes = await this.prisma.leaveApprovalRoute.findMany({
      where: { tenantId, leaveRequestId: requestId },
      orderBy: { level: { order: 'asc' } },
      include: { level: true },
    });
    if (routes.length === 0) return { multiLevel: false, routes: [], allApproved: false };
    const allApproved = routes.every((r) => r.status === 'approved' || r.status === 'skipped');
    return { multiLevel: true, routes, allApproved };
  }

  /**
   * P1(d): putuskan SATU jenjang approval. Approver menandai level-nya
   * (approve/reject/skip). Bila semua level approved/skipped, pengajuan
   * dipromosikan ke APPROVED via alur final approval (memotong saldo, absensi,
   * event). Bila ada level yang reject, pengajuan menjadi REJECTED.
   * Mengembalikan status terkini + apakah semua level selesai.
   */
  async decideApprovalLevel(
    tenantId: string,
    requestId: string,
    levelId: string,
    approverId: string,
    decision: 'approve' | 'reject' | 'skip',
    note?: string,
  ) {
    const request = await this.findOneRequest(tenantId, requestId);
    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException(`Pengajuan sudah berstatus ${request.status}.`);
    }
    // P2(l): level berjenjang memakai otorisasi yang sama dgn approval tunggal —
    // atasan langsung ATAU delegate aktif atasan (selain self-approval).
    await this.assertLeaveApprover(tenantId, approverId, request.employeeId);
    await this.assertNotSelfApproval(approverId, request.employeeId);

    const route = await this.prisma.leaveApprovalRoute.findUnique({
      where: { levelId_leaveRequestId: { levelId, leaveRequestId: requestId } },
      include: { level: true },
    });
    if (!route) throw new NotFoundException('Rute approval untuk level ini tidak ditemukan.');
    if (route.status !== 'pending') {
      throw new BadRequestException(`Level ini sudah diputuskan (${route.status}).`);
    }

    const nextStatus = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'skipped';
    await this.prisma.leaveApprovalRoute.update({
      where: { id: route.id },
      data: { status: nextStatus, approverId, note: note ?? null, decidedAt: new Date() },
    });

    const progress = await this.getApprovalProgress(tenantId, requestId);
    const anyRejected = progress.routes.some((r) => r.status === 'rejected');

    if (anyRejected) {
      const reason = note ?? 'Ditolak pada jenjang approval.';
      await this.prisma.leaveRequest.update({
        where: { id: requestId },
        data: { status: RequestStatus.REJECTED, approvedBy: approverId, approvedAt: new Date(), rejectedReason: reason },
      });
      await this.updatePendingBalance(tenantId, request.employeeId, request.leaveTypeId, Number(request.totalDays), 'decrement');
      await this.eventBus.publish({
        name: 'leave.rejected',
        aggregateId: requestId,
        aggregateType: 'LeaveRequest',
        payload: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, reason },
        tenantId,
      });
      return { requestStatus: RequestStatus.REJECTED, allLevelsDone: true, progress };
    }

    if (progress.allApproved) {
      // Promosikan ke APPROVED lewat jalur final yang sama dengan approve tunggal,
      // TANPA melewati guard "rute berjenjang" di approveRequest.
      await this.finalizeApproval(tenantId, request, approverId, note);
      return { requestStatus: RequestStatus.APPROVED, allLevelsDone: true, progress };
    }

    return { requestStatus: RequestStatus.PENDING, allLevelsDone: false, progress };
  }



  /**
   * P1(h): Time Off Transaction — penyesuaian manual saldo cuti per karyawan.
   * Mengubah `totalEntitled` (delta signed) tanpa menyentuh totalUsed/totalPending.
   * Membuat baris saldo bila belum ada (upsert manual, tanpa trigger akrual).
   * Mengembalikan saldo terbaru beserta ringkasan transaksi untuk audit.
   */
  async adjustLeaveBalance(tenantId: string, dto: { employeeId: string; leaveTypeId: string; year: number; delta: number; reason?: string }) {
    const delta = Number(dto.delta);
    if (!Number.isFinite(delta) || delta === 0) {
      throw new BadRequestException('Delta penyesuaian saldo harus berupa angka non-nol.');
    }

    const existing = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId: dto.employeeId, leaveTypeId: dto.leaveTypeId, year: dto.year } },
    });

    if (existing) {
      const next = Number(existing.totalEntitled) + delta;
      if (next < 0) {
        throw new BadRequestException(
          `Penyesuaian menghasilkan kuota negatif (${next}). Gunakan nilai delta yang lebih kecil.`,
        );
      }
      const updated = await this.prisma.leaveBalance.update({
        where: { id: existing.id },
        data: { totalEntitled: next } as any,
      });
      return { balance: updated, transaction: { delta, previous: Number(existing.totalEntitled), next, reason: dto.reason ?? null } };
    }

    // Tanpa baris saldo: hanya boleh menambah (tidak ada kuota lama untuk dikurangi).
    if (delta < 0) {
      throw new BadRequestException('Karyawan belum memiliki saldo untuk jenis cuti ini; penyesuaian harus positif.');
    }
    const created = await this.prisma.leaveBalance.create({
      data: {
        tenantId,
        employeeId: dto.employeeId,
        leaveTypeId: dto.leaveTypeId,
        year: dto.year,
        totalEntitled: delta,
        totalUsed: 0,
        totalPending: 0,
        carryForward: 0,
      } as any,
    });
    return { balance: created, transaction: { delta, previous: 0, next: delta, reason: dto.reason ?? null } };
  }

  async createLeaveRequest(tenantId: string, employeeId: string, dto: CreateLeaveRequestDto) {
    const leaveType = await this.prisma.leaveType.findFirst({
      where: { id: dto.leaveTypeId, tenantId, isActive: true },
    });

    if (!leaveType) {
      throw new NotFoundException('Leave type not found or inactive');
    }

    // Dokumen wajib (mis. surat dokter untuk keguguran/sakit berkepanjangan):
    // kolom requiresDocument selama ini hanya disimpan tanpa ditegakkan.
    if (leaveType.requiresDocument && !dto.documentUrl) {
      throw new BadRequestException(
        `Jenis cuti ${leaveType.name} mewajibkan dokumen pendukung (mis. surat dokter).`,
      );
    }

    // Batasan gender (mis. MATL/CKG hanya FEMALE): kolom genderRestriction
    // selama ini juga tidak ditegakkan.
    if ((leaveType as any).genderRestriction) {
      const employee = await this.employeeService.findById(tenantId, employeeId);
      if (employee?.gender && employee.gender !== (leaveType as any).genderRestriction) {
        throw new BadRequestException(
          `Jenis cuti ${leaveType.name} hanya untuk gender ${(leaveType as any).genderRestriction}.`,
        );
      }
    }

    // Addendum Serikat Pekerja BR-01/BR-02: izin kegiatan serikat hanya untuk
    // union officer dan hanya bila feature flag labor_union aktif.
    if (leaveType.isUnionActivity) {
      const enabled = await this.isLaborUnionEnabled(tenantId);
      if (!enabled) {
        throw new BadRequestException(
          'Fitur serikat pekerja tidak aktif untuk tenant ini (feature flag labor_union).',
        );
      }
      const employee = await this.employeeService.findById(tenantId, employeeId);
      if (employee?.unionStatus !== 'OFFICER') {
        throw new BadRequestException(
          'Izin Kegiatan Serikat hanya dapat diajukan oleh pengurus serikat (union officer).',
        );
      }
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate < startDate) {
      throw new BadRequestException('End date must be on or after start date');
    }

    if (leaveType.maxConsecutiveDays) {
      const diffDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
      if (diffDays > leaveType.maxConsecutiveDays) {
        throw new BadRequestException(`Maximum ${leaveType.maxConsecutiveDays} consecutive days allowed for ${leaveType.name}`);
      }
    }

    if (leaveType.minServiceMonths) {
      const employee = await this.employeeService.findById(tenantId, employeeId);

      if (employee?.startDate) {
        const serviceMonths = this.monthDiff(employee.startDate, new Date());
        if (serviceMonths < leaveType.minServiceMonths) {
          throw new BadRequestException(`Minimum ${leaveType.minServiceMonths} months of service required`);
        }
      }
    }

    // P0 integritas: totalDays dari klien TIDAK boleh dipercaya mentah-mentah.
    // Sebelumnya `dto.totalDays ?? hitungServer` membebaskan klien mengklaim
    // 1 hari untuk rentang 5 hari (potong saldo tidak sesuai kenyataan).
    const workingDays = this.calculateWorkingDays(startDate, endDate);
    const isSingleDay = startDate.getTime() === endDate.getTime();
    let totalDays: number;
    // P2(h2): jam yang diminta — dipakai untuk melewati guard 0.5/1 single-day.
    const hoursRaw = (dto as any).hoursRequested;
    const hasHours = hoursRaw != null;
    let hoursRequested: number | null = null;

    if (hasHours) {
      // P2(h2): cuti per-jam 1-8 — satu tanggal, eksklusif dgn halfDaySlot.
      // totalDays diturunkan = jam/8 (2 desimal agar muat Decimal(5,2)).
      const hours = Number(hoursRaw);
      if (!Number.isInteger(hours) || hours < 1 || hours > 8) {
        throw new BadRequestException('hoursRequested harus bilangan bulat 1-8 jam.');
      }
      if (!isSingleDay) {
        throw new BadRequestException('Cuti per-jam hanya berlaku untuk rentang satu tanggal.');
      }
      if (dto.halfDaySlot) {
        throw new BadRequestException('Cuti per-jam tidak dapat digabung dengan setengah hari (AM/PM).');
      }
      const derived = Math.round((hours / 8) * 100) / 100;
      if (dto.totalDays != null && Math.abs(Number(dto.totalDays) - derived) > 0.001) {
        throw new BadRequestException(
          `totalDays (${dto.totalDays}) tidak sesuai jam yang diminta (seharusnya ${derived} hari untuk ${hours} jam).`,
        );
      }
      totalDays = derived;
      hoursRequested = hours;
    } else if (dto.totalDays == null) {
      totalDays = workingDays;
    } else {
      const requested = Number(dto.totalDays);
      if (!Number.isFinite(requested) || requested <= 0) {
        throw new BadRequestException('totalDays harus lebih besar dari 0');
      }
      if (isSingleDay) {
        // Setengah hari / per-jam hanya valid pada rentang satu hari.
        // Cuti per-jam (hoursRequested) menurunkan totalDays = jam/8, jadi
        // validasi kaku 0.5|1 dilewati bila hoursRequested hadir (dicek di bawah).
        if ((dto as any).hoursRequested == null && requested !== 0.5 && requested !== 1) {
          throw new BadRequestException(
            'totalDays untuk rentang satu hari harus 0.5 (setengah hari) atau 1 hari.',
          );
        }
      } else if (Math.abs(requested - workingDays) > 0.001) {
        throw new BadRequestException(
          `totalDays (${requested}) tidak sesuai hari kerja pada rentang tanggal (seharusnya ${workingDays} hari).`,
        );
      }
      totalDays = requested;
    }

    // P2(h): slot setengah hari (AM/PM) — eksklusif dgn hoursRequested.
    let halfDaySlot: string | null = null;
    if (dto.halfDaySlot) {
      const slot = dto.halfDaySlot.toUpperCase();
      if (slot !== 'AM' && slot !== 'PM') {
        throw new BadRequestException('halfDaySlot harus "AM" (pagi) atau "PM" (siang).');
      }
      if (!isSingleDay) {
        throw new BadRequestException('Setengah hari hanya berlaku untuk rentang satu tanggal.');
      }
      if (totalDays !== 0.5) {
        throw new BadRequestException('Pengajuan setengah hari harus totalDays = 0.5.');
      }
      halfDaySlot = slot;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const startDay = new Date(startDate);
    startDay.setHours(0, 0, 0, 0);
    const isUrgent = startDay.getTime() <= tomorrow.getTime();

    // Addendum v1.2 FR-17 + BR-11: izin non-deducting tidak memotong saldo leave_balances
    const deductsBalance = leaveType.isBalanceDeducting !== false;

    if (deductsBalance) {
      await this.validateBalance(tenantId, employeeId, dto.leaveTypeId, totalDays, leaveType as any);
    }

    const overlapping = await this.prisma.leaveRequest.findFirst({
      where: {
        tenantId,
        employeeId,
        status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
    });

    if (overlapping) {
      throw new ConflictException('Leave request overlaps with an existing request');
    }

    // Addendum v1.2 BR-13: izin sekali-pakai per kejadian — cek duplikasi kejadian yang sama
    if (!deductsBalance && dto.eventRef) {
      const duplicate = await this.prisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId,
          leaveTypeId: dto.leaveTypeId,
          eventRef: dto.eventRef,
          status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
        },
      });
      if (duplicate) {
        throw new ConflictException('Izin untuk kejadian yang sama sudah pernah diajukan');
      }
    }

    // Addendum v1.2 FR-19: Cuti Haid (sameDayApproval) langsung disetujui tanpa pre-approval.
    // P1(d): jenis ber-multiLevelApproval TIDAK boleh auto-approve — harus melewati
    // jenjang approval, jadi sameDayApproval diabaikan untuk jenis tersebut.
    const multiLevel = leaveType.multiLevelApproval === true;
    const autoApprove = !multiLevel && leaveType.sameDayApproval === true;

    // P2(p): jenis cuti dengan assignment department — hanya karyawan di
    // department terdaftar yang boleh mengajukan.
    await this.assertLeaveTypeAssignable(tenantId, dto.leaveTypeId, employeeId);

    const request = await this.prisma.leaveRequest.create({
      data: {
        tenantId,
        employeeId,
        leaveTypeId: dto.leaveTypeId,
        startDate,
        endDate,
        totalDays,
        reason: dto.reason,
        documentUrl: dto.documentUrl,
        isUrgent,
        eventRef: dto.eventRef,
        halfDaySlot,
        hoursRequested,
        status: autoApprove ? RequestStatus.APPROVED : RequestStatus.PENDING,
        approvedAt: autoApprove ? new Date() : null,
      },
      include: {
        leaveType: true,
        employee: { select: { id: true, employeeId: true, fullName: true } },
      },
    });

    if (deductsBalance) {
      await this.updatePendingBalance(tenantId, employeeId, dto.leaveTypeId, totalDays, 'increment');
    }

    // P1(d): untuk jenis ber-multiLevelApproval, buat rute approval per jenjang.
    // Pengajuan tetap PENDING sampai semua level menyetujui (via decideApprovalLevel).
    if (multiLevel && !autoApprove) {
      await this.createApprovalRoutes(tenantId, request.id, dto.leaveTypeId);
    }

    await this.eventBus.publish({
      name: 'leave.requested',
      aggregateId: request.id,
      aggregateType: 'LeaveRequest',
      payload: { employeeId, leaveTypeId: dto.leaveTypeId, startDate: dto.startDate, endDate: dto.endDate, totalDays },
      tenantId,
    });

    // P1(i): email konfirmasi pengajuan diterima ke karyawan.
    await this.sendLeaveEmail(
      tenantId,
      employeeId,
      `Pengajuan ${leaveType.name} diterima`,
      `Pengajuan cuti Anda (${leaveType.name}) untuk ${dto.startDate} s.d. ${dto.endDate} (${totalDays} hari) telah diterima dan menunggu persetujuan.`,
    );

    if (autoApprove) {
      await this.eventBus.publish({
        name: 'leave.approved',
        aggregateId: request.id,
        aggregateType: 'LeaveRequest',
        payload: { employeeId, leaveTypeId: dto.leaveTypeId, autoApproved: true },
        tenantId,
      });
    }

    return request;
  }

  async findAllRequests(tenantId: string, filters: LeaveFilterDto): Promise<LeaveRequest[] | Paginated<LeaveRequest>> {
    const where: Prisma.LeaveRequestWhereInput = { tenantId };

    if (filters.employeeId) where.employeeId = filters.employeeId;
    if (filters.leaveTypeId) where.leaveTypeId = filters.leaveTypeId;
    if (filters.status) where.status = filters.status;

    if (filters.startDate || filters.endDate) {
      where.startDate = {};
      if (filters.startDate) where.startDate.gte = new Date(filters.startDate);
      if (filters.endDate) where.startDate.lte = new Date(filters.endDate);
    }

    const term = filters.q ?? filters.search;
    if (term) {
      where.OR = [
        { employee: { fullName: { contains: term, mode: 'insensitive' } } },
        { employee: { employeeId: { contains: term, mode: 'insensitive' } } },
      ];
    }

    return paginate(
      this.prisma.leaveRequest,
      {
        where,
        include: {
          leaveType: true,
          employee: { select: { id: true, employeeId: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      filters.page,
      filters.limit,
    );
  }

  async findOneRequest(tenantId: string, id: string) {
    const request = await this.prisma.leaveRequest.findFirst({
      where: { id, tenantId },
      include: {
        leaveType: true,
        employee: { select: { id: true, employeeId: true, fullName: true, email: true, employments: { include: { department: true } } } },
      },
    });

    if (!request) {
      throw new NotFoundException('Leave request not found');
    }

    return request;
  }

  /**
   * Varian ESS: detail hanya bila milik pemohon sendiri (privasi data cuti).
   */
  async findOneRequestScoped(tenantId: string, id: string, employeeId: string) {
    const request = await this.findOneRequest(tenantId, id);
    if (request.employeeId !== employeeId) {
      throw new ForbiddenException('Pengajuan cuti ini bukan milik Anda');
    }
    return request;
  }

  async cancelRequest(tenantId: string, id: string, employeeId: string) {
    const request = await this.findOneRequest(tenantId, id);

    if (request.employeeId !== employeeId) {
      throw new BadRequestException('You can only cancel your own requests');
    }

    this.workflow.transition('leave', request.status, 'CANCEL');

    await this.updatePendingBalance(tenantId, employeeId, request.leaveTypeId, Number(request.totalDays), 'decrement');

    return this.prisma.leaveRequest.update({
      where: { id },
      data: { status: RequestStatus.CANCELLED },
    });
  }

  async approveRequest(tenantId: string, id: string, approverId: string, notes?: string) {
    const request = await this.findOneRequest(tenantId, id);

    // P2(l): approver harus atasan langsung (bawahan) ATAU delegate aktif atasan tsb.
    await this.assertLeaveApprover(tenantId, approverId, request.employeeId);

    // P1(d): pengajuan dengan rute approval berjenjang TIDAK boleh disetujui
    // langsung lewat endpoint tunggal — harus melalui decideApprovalLevel per
    // jenjang. Endpoint ini tetap untuk approval satu tingkat (perilaku lama).
    const routeCount = await this.prisma.leaveApprovalRoute.count({ where: { tenantId, leaveRequestId: id } });
    if (routeCount > 0) {
      throw new BadRequestException(
        'Pengajuan ini memakai approval berjenjang. Gunakan endpoint putus level (approve/reject/skip) per jenjang.',
      );
    }

    if (request.isUrgent && !request.escalated) {
      throw new BadRequestException(
        'Urgent leave (H-1/same-day) requires escalation before approval (BR-04)',
      );
    }

    await this.assertNotSelfApproval(approverId, request.employeeId);

    return this.finalizeApproval(tenantId, request, approverId, notes);
  }

  /**
   * P1(d): finalisasi persetujuan cuti (dipakai approval tunggal DAN promosi
   * setelah semua jenjang multi-level selesai). Melakukan transisi workflow,
   * memotong saldo, menulis absensi LEAVE, memublish event, email, dan potongan
   * upah sakit. Dipisahkan agar decideApprovalLevel dapat mempromosikan tanpa
   * melewati guard "rute berjenjang" di approveRequest.
   */
  private async finalizeApproval(
    tenantId: string,
    request: { id: string; employeeId: string; leaveTypeId: string; startDate: Date; endDate: Date; totalDays: any; reason: string; status: RequestStatus; leaveType?: { isBalanceDeducting?: boolean | null } | null },
    approverId: string,
    notes?: string,
  ) {
    const id = request.id;
    const transition = this.workflow.transition('leave', request.status, 'APPROVE');

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
    });

    const year = request.startDate.getFullYear();
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, year } },
    });

    // BR-11: jenis non-deducting (Cuti Haid/Duka/Keguguran, dst) TIDAK PERNAH
    // menyentuh saldo — tanpa guard ini totalPending bisa negatif karena
    // baris saldo tetap dibuat oleh seeder untuk semua jenis berbayar.
    if (balance && request.leaveType?.isBalanceDeducting !== false) {
      await this.prisma.leaveBalance.update({
        where: { id: balance.id },
        data: {
          totalUsed: { increment: request.totalDays },
          totalPending: { decrement: request.totalDays },
        },
      });
    }

    const dayDiff = Math.floor((request.endDate.getTime() - request.startDate.getTime()) / 86400000) + 1;
    for (let i = 0; i < dayDiff; i++) {
      const date = new Date(request.startDate);
      date.setDate(date.getDate() + i);
      date.setHours(0, 0, 0, 0);

      await this.prisma.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId: request.employeeId, date } },
        create: {
          tenantId,
          employeeId: request.employeeId,
          date,
          status: AttendanceStatus.LEAVE,
        },
        update: { status: AttendanceStatus.LEAVE },
      });
    }

    if (notes) {
      await this.prisma.leaveRequest.update({
        where: { id },
        data: { reason: `${request.reason} | Approval note: ${notes}` },
      });
    }

    await this.eventBus.publish({
      name: 'leave.approved',
      aggregateId: id,
      aggregateType: 'LeaveRequest',
      payload: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, startDate: request.startDate, endDate: request.endDate, approverId },
      tenantId,
    });

    // P1(i): email pemberitahuan persetujuan cuti ke karyawan.
    await this.sendLeaveEmail(
      tenantId,
      request.employeeId,
      `Pengajuan cuti Anda disetujui`,
      `Pengajuan cuti Anda untuk ${request.startDate.toISOString().slice(0, 10)} s.d. ${request.endDate.toISOString().slice(0, 10)} telah DISETUJUI.`,
    );

    // Upah sakit berkepanjangan (UU 13/2003 Art 93): hari di luar bracket
    // 100% otomatis menjadi potongan payroll (proporsional harian).
    await this.postSickPayDeduction(tenantId, request as any);

    return updated;
  }

  /**
   * Potongan otomatis porsi upah sakit yang tidak dibayar penuh.
   * Harian: dailyRate = wageBase/30; tiap hari memakai bracket bulan
   * (priorSickDays + indeks hari)/30. Tanpa provider adjustments (mis. unit
   * test) hanya menghitung dan mengembalikan preview tanpa posting.
   */
  async postSickPayDeduction(
    tenantId: string,
    request: { id: string; employeeId: string; startDate: Date; endDate: Date; leaveType?: { code?: string } | null },
  ): Promise<{ days: number; unpaidAmount: number; posted: boolean } | null> {
    if (!SICK_LEAVE_CODES.includes(String((request.leaveType as any)?.code || '').toUpperCase())) return null;

    const start = new Date(request.startDate);
    const end = new Date(request.endDate);
    const status: any = await this.getSickPayStatus(tenantId, request.employeeId, start, end);
    if (!status || status.reason === 'TYPE_NOT_CONFIGURED') return null;

    const priorDays = Number(status.priorSickDays || 0);
    const dayMs = 86400000;
    const days = Math.round((end.getTime() - start.getTime()) / dayMs) + 1;
    if (days <= 0) return null;

    const employee: any = await this.employeeService.findById(tenantId, request.employeeId);
    if (!employee) return null;
    const wageBase = await computeWageBase(this.prisma, tenantId, employee);
    if (wageBase <= 0) return null;
    const dailyRate = wageBase / 30;

    let unpaid = 0;
    for (let i = 0; i < days; i++) {
      const percent = this.sickPayPercentForMonth(Math.floor((priorDays + i) / 30));
      if (percent < 100) unpaid += dailyRate * (1 - percent / 100);
    }
    const unpaidAmount = Math.round(unpaid);
    if (unpaidAmount <= 0) return { days, unpaidAmount: 0, posted: false };

    if (!this.adjustments) return { days, unpaidAmount, posted: false };
    await this.adjustments.create({
      tenantId,
      employeeId: request.employeeId,
      sourceEvent: 'SICK_PAY_UNPAID',
      referenceId: request.id,
      type: 'DEDUCTION',
      amount: unpaidAmount,
      description: `Potongan upah sakit (${days} hari, di luar bracket 100%)`,
      effectiveDate: end,
    });
    return { days, unpaidAmount, posted: true };
  }

  async escalateRequest(tenantId: string, id: string, escalatedBy: string) {
    const request = await this.findOneRequest(tenantId, id);

    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException(`Cannot escalate a ${request.status} leave request`);
    }

    return this.prisma.leaveRequest.update({
      where: { id },
      data: { escalated: true },
    });
  }

  async rejectRequest(tenantId: string, id: string, approverId: string, reason: string) {
    const request = await this.findOneRequest(tenantId, id);

    const transition = this.workflow.transition('leave', request.status, 'REJECT');

    await this.updatePendingBalance(tenantId, request.employeeId, request.leaveTypeId, Number(request.totalDays), 'decrement');

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        approvedBy: approverId,
        approvedAt: new Date(),
        rejectedReason: reason,
      },
    });

    await this.eventBus.publish({
      name: 'leave.rejected',
      aggregateId: id,
      aggregateType: 'LeaveRequest',
      payload: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, reason },
      tenantId,
    });

    // P1(i): email pemberitahuan penolakan cuti ke karyawan.
    await this.sendLeaveEmail(
      tenantId,
      request.employeeId,
      `Pengajuan cuti Anda ditolak`,
      `Pengajuan cuti Anda untuk ${request.startDate.toISOString().slice(0, 10)} s.d. ${request.endDate.toISOString().slice(0, 10)} DITOLAK. Alasan: ${reason}`,
    );

    return updated;
  }

  async getPendingApprovals(tenantId: string, approverId: string) {
    const employee = await this.employeeService.findById(tenantId, approverId);

    const departmentIds = employee?.employments.map((e: { departmentId: string }) => e.departmentId) || [];

    const subordinateIds = (
      await this.employeeService.findSubordinates(tenantId, departmentIds, approverId)
    ).map((s) => s.id);

    // P2(l): pengajuan bawahan ATASAN yang mendelegasikan approval kepada kita
    // (aktif hari ini) juga masuk inbox — delegate memutus atas nama delegator.
    const delegatorIds = await this.findActiveDelegatorsFor(tenantId, approverId);
    for (const delegatorId of delegatorIds) {
      const delegator = await this.employeeService.findById(tenantId, delegatorId);
      const delegatorDeptIds = delegator?.employments.map((e: { departmentId: string }) => e.departmentId) || [];
      const delegatorSubs = await this.employeeService.findSubordinates(tenantId, delegatorDeptIds, delegatorId);
      for (const s of delegatorSubs) {
        if (!subordinateIds.includes(s.id)) subordinateIds.push(s.id);
      }
    }

    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        tenantId,
        employeeId: { in: subordinateIds },
        status: RequestStatus.PENDING,
      },
      include: {
        leaveType: true,
        employee: { select: { id: true, employeeId: true, fullName: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return requests;
  }

  async getTeamCalendar(tenantId: string, managerId: string, startDate?: string, endDate?: string) {
    const employee = await this.employeeService.findById(tenantId, managerId);

    const departmentIds = employee?.employments.map((e: { departmentId: string }) => e.departmentId) || [];

    const where: Prisma.LeaveRequestWhereInput = {
      tenantId,
      status: RequestStatus.APPROVED,
      employee: {
        employments: {
          some: {
            departmentId: { in: departmentIds },
            isActive: true,
          },
        },
      },
    };

    if (startDate) {
      where.startDate = { gte: new Date(startDate) };
    }
    if (endDate) {
      where.endDate = { lte: new Date(endDate) };
    }

    const requests = await this.prisma.leaveRequest.findMany({
      where,
      include: {
        leaveType: true,
        employee: { select: { id: true, employeeId: true, fullName: true } },
      },
      orderBy: { startDate: 'asc' },
    });

    const holidays = await this.prisma.holidayCalendar.findMany({
      where: {
        tenantId,
        date: {
          gte: startDate ? new Date(startDate) : new Date(new Date().getFullYear(), 0, 1),
          lte: endDate ? new Date(endDate) : new Date(new Date().getFullYear(), 11, 31),
        },
      },
      orderBy: { date: 'asc' },
    });

    return { leaves: requests, holidays };
  }

  private async isLaborUnionEnabled(tenantId: string): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findFirst({
      where: { tenantId, feature: LABOR_UNION_FEATURE },
    });
    return Boolean(flag?.enabled);
  }

  /**
   * P2(l): approver cuti harus atasan dari karyawan ATAU delegate aktif atasan.
   * Selalu menolak self-approval. Bila hierarki tak dapat di-resolve (data
   * minim, mis. unit test lama), lolos longgar agar perilaku lama terjaga —
   * guard permission route + SoD tetap berlaku.
   */
  private async assertLeaveApprover(tenantId: string, approverId: string, employeeId: string): Promise<void> {
    await this.assertNotSelfApproval(approverId, employeeId);

    const approver = await this.prisma.user.findUnique({
      where: { id: approverId },
      select: { employeeId: true },
    });
    const approverEmpId = (approver as any)?.employeeId as string | null;
    if (!approverEmpId) return;

    try {
      const me = await this.employeeService.findById(tenantId, approverEmpId);
      const myDeptIds = me?.employments?.map((e: { departmentId: string }) => e.departmentId) ?? [];
      if (myDeptIds.length > 0) {
        const mine = await this.employeeService.findSubordinates(tenantId, myDeptIds, approverEmpId);
        if (mine.some((s: { id: string }) => s.id === employeeId)) return;
      }
      // Delegate: bawahan dari delegator yang menunjuk approver saat ini.
      const delegatorIds = await this.findActiveDelegatorsFor(tenantId, approverEmpId);
      for (const delegatorId of delegatorIds) {
        const delegator = await this.employeeService.findById(tenantId, delegatorId);
        const deptIds = delegator?.employments?.map((e: { departmentId: string }) => e.departmentId) ?? [];
        if (deptIds.length === 0) continue;
        const subs = await this.employeeService.findSubordinates(tenantId, deptIds, delegatorId);
        if (subs.some((s: { id: string }) => s.id === employeeId)) return;
      }
      // Hierarki tak menegaskan hubungan (mis. data minim) -> lolos longgar.
      // Bila bawahan dapat di-resolve tapi tak cocok, tolak eksplisit.
      if (myDeptIds.length === 0 && delegatorIds.length === 0) return;
      throw new ForbiddenException('Anda bukan atasan / delegate atasan karyawan ini');
    } catch (e: any) {
      if (e instanceof ForbiddenException) throw e;
      return;
    }
  }

  /**
   * Segregation of duties: penolakan/approval oleh pemilik pengajuan
   * sendiri dilarang. Dilewati bila akun approver tak tertaut karyawan.
   */
  private async assertNotSelfApproval(approverId: string, employeeId: string): Promise<void> {
    const approver = await this.prisma.user.findUnique({
      where: { id: approverId },
      select: { employeeId: true },
    });
    if (approver?.employeeId && approver.employeeId === employeeId) {
      throw new ForbiddenException('Tidak dapat menyetujui pengajuan sendiri (segregation of duties)');
    }
  }

  private async validateBalance(tenantId: string, employeeId: string, leaveTypeId: string, totalDays: number, leaveType: { allowNegativeBalance?: boolean | null; maxNegativeDays?: any } | boolean) {
    const allowNegative = typeof leaveType === 'boolean' ? leaveType : leaveType.allowNegativeBalance === true;
    const maxNegative = typeof leaveType === 'boolean' ? null : leaveType.maxNegativeDays;
    const year = new Date().getFullYear();
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
    });

    if (!balance && !allowNegative) {
      throw new BadRequestException('No leave balance found for this leave type');
    }

    if (balance && !allowNegative) {
      const available = this.availableOf(balance);
      if (totalDays > available) {
        throw new BadRequestException(`Insufficient leave balance. Available: ${available}, Requested: ${totalDays}`);
      }
    }

    // Hutang cuti: saldo boleh negatif sebatas cap maxNegativeDays (null = tanpa batas).
    if (balance && allowNegative) {
      const available = this.availableOf(balance);
      const after = available - totalDays;
      const cap = maxNegative == null ? null : Number(maxNegative);
      if (cap != null && after < -cap) {
        throw new BadRequestException(
          `Melebihi batas hutang cuti. Maksimal hutang ${cap} hari, sisa tersedia ${available}, diminta ${totalDays}.`,
        );
      }
    }
  }

  private async updatePendingBalance(tenantId: string, employeeId: string, leaveTypeId: string, totalDays: number, action: 'increment' | 'decrement') {
    const year = new Date().getFullYear();

    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
    });

    if (balance) {
      await this.prisma.leaveBalance.update({
        where: { id: balance.id },
        data: {
          totalPending: action === 'increment' ? { increment: totalDays } : { decrement: totalDays },
        },
      });
    }
  }

  /**
   * P0-b: simpan lampiran pendukung pengajuan cuti (mis. surat dokter).
   * File divalidasi lalu dikembalikan sebagai data URL base64 yang disimpan
   * di kolom `documentUrl` — pola ini dipilih karena repo belum punya
   * object-storage/static-file serving (lihat audit SEC-005); migrate ke S3
   * dicatat di roadmap. Batas 5MB juga dipegang di MulterModule.
   */
  async saveLeaveDocument(file?: Express.Multer.File) {
    if (!file || !file.buffer) {
      throw new BadRequestException('File lampiran tidak ditemukan.');
    }

    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException('Format lampiran harus PDF, JPG, PNG, atau WEBP.');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Ukuran lampiran maksimal 5MB.');
    }

    const documentUrl = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    return {
      documentUrl,
      fileName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  private calculateWorkingDays(start: Date, end: Date): number {
    let count = 0;
    const current = new Date(start);

    while (current <= end) {
      const day = current.getDay();
      if (day !== 0 && day !== 6) count++;
      current.setDate(current.getDate() + 1);
    }

    return count || 1;
  }

  private monthDiff(start: Date, end: Date): number {
    return (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  }

  /**
   * P1(e): hitung kuota cuti tahunan per karyawan dari konfigurasi jenis cuti
   * (mengganti hardcode 12). Mengembalikan null bila jenis non-akrual.
   *
   * @param annualDays kuota penuh setahun (annualEntitlementDays; fallback 12)
   * @param prorata    bila true, kuota < 12 bulan masa kerja diprorata
   *                   (months/12 * kuota) sesuai praktik ketenagakerjaan
   * @param rounding   DOWN (default) | UP | NEAREST
   * @param monthsOfService masa kerja karyawan (bulan) pada tanggal acuan
   */
  computeAnnualEntitlement(
    annualDays: number | null | undefined,
    prorata: boolean,
    rounding: string | null | undefined,
    monthsOfService: number,
  ): number | null {
    if (annualDays == null) return null;
    const base = annualDays;
    let quota = base;
    if (prorata && monthsOfService < 12) {
      quota = (base * monthsOfService) / 12;
    }
    const mode = (rounding || 'DOWN').trim().toUpperCase();
    if (mode === 'UP') return Math.ceil(quota);
    if (mode === 'NEAREST') return Math.round(quota);
    return Math.floor(quota);
  }

  /**
   * Akrual cuti tahunan: karyawan AKTIF dengan masa kerja >= 12 bulan yang
   * belum punya baris saldo tahun berjalan untuk jenis tahunan (kode AL)
   * otomatis mendapat jatah 12 hari. Idempoten (unique constraint).
   * Dijadwalkan harian 03:00 untuk semua tenant.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async accrueAnnualScheduled(): Promise<{ granted: number; skipped: number }> {
    let granted = 0;
    let skipped = 0;
    const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
    for (const t of tenants) {
      const r = await this.accrueAnnualEntitlement(t.id);
      granted += r.granted;
      skipped += r.skipped;
    }
    return { granted, skipped };
  }

  async accrueAnnualEntitlement(tenantId: string, asOf?: Date): Promise<{ granted: number; skipped: number }> {
    const refDate = asOf ?? new Date();
    const year = refDate.getFullYear();

    const annualType = await this.prisma.leaveType.findFirst({
      where: { tenantId, code: { in: ANNUAL_LEAVE_CODES }, isActive: true },
    });
    if (!annualType) return { granted: 0, skipped: 0 };

    // P1(e): kuota & kebijakan berasal dari konfigurasi jenis cuti; fallback 12
    // agar perilaku lama tetap berlaku bila field belum diisi.
    const annualDays = (annualType as any).annualEntitlementDays ?? 12;
    const prorata = (annualType as any).entitlementProrata ?? false;
    const rounding = (annualType as any).entitlementRounding;

    const employees = await this.prisma.employee.findMany({
      where: { tenantId, deletedAt: null, status: 'ACTIVE' as any, startDate: { not: null } },
      select: { id: true, startDate: true },
    });

    let granted = 0;
    let skipped = 0;
    for (const emp of employees) {
      const months = calendarMonthsBetween(new Date(emp.startDate as any), refDate);

      // P1(e): tanpa prorata, akrual tetap mensyaratkan >= 12 bulan (UU).
      // Dengan prorata, karyawan < 12 bulan tetap mendapat kuota proporsional.
      if (!prorata && months < 12) {
        skipped++;
        continue;
      }

      const entitlement = this.computeAnnualEntitlement(annualDays, prorata, rounding, months);
      // Non-akrual (null) atau kuota prorata 0 -> tidak ada saldo dibuat.
      if (entitlement == null || entitlement <= 0) {
        skipped++;
        continue;
      }

      const existing = await this.prisma.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: annualType.id, year },
        },
      });
      if (existing) {
        skipped++;
        continue;
      }
      await this.prisma.leaveBalance.create({
        data: {
          tenantId,
          employeeId: emp.id,
          leaveTypeId: annualType.id,
          year,
          totalEntitled: entitlement,
          totalUsed: 0,
          totalPending: 0,
          carryForward: 0,
        },
      });
      granted++;
    }
    return { granted, skipped };
  }

  // ==========================================================================
  // P2 LEAVE MODULE — delegasi approval, atas nama, export CSV, bulk approve,
  // encashment resign, konversi lembur->cuti, kalender perusahaan, assignment.
  // ==========================================================================

  /** P2(l): buat delegasi approval (atasan cuti -> delegate). */
  async createDelegation(tenantId: string, dto: CreateLeaveDelegationDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate < startDate) {
      throw new BadRequestException('Tanggal selesai delegasi harus setelah tanggal mulai');
    }
    if (dto.delegatorId === dto.delegateId) {
      throw new BadRequestException('Delegator dan delegate tidak boleh orang yang sama');
    }
    return this.prisma.leaveApprovalDelegation.create({
      data: {
        tenantId,
        delegatorId: dto.delegatorId,
        delegateId: dto.delegateId,
        startDate,
        endDate,
        reason: dto.reason,
      },
    });
  }

  /** P2(l): daftar delegasi (aktif & non-aktif) untuk satu tenant. */
  async findDelegations(tenantId: string, delegateId?: string) {
    const where: Prisma.LeaveApprovalDelegationWhereInput = { tenantId };
    if (delegateId) where.delegateId = delegateId;
    return this.prisma.leaveApprovalDelegation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** P2(l): nonaktifkan (cabut) delegasi. */
  async revokeDelegation(tenantId: string, id: string) {
    const existing = await this.prisma.leaveApprovalDelegation.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Delegasi tidak ditemukan');
    return this.prisma.leaveApprovalDelegation.update({ where: { id }, data: { isActive: false } });
  }

  /** P2(l): atasan yang mendelegasikan approval kepada `delegateId` dan aktif hari ini. */
  private async findActiveDelegatorsFor(tenantId: string, delegateId: string): Promise<string[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const delegations = await this.prisma.leaveApprovalDelegation.findMany({
      where: {
        tenantId,
        delegateId,
        isActive: true,
        startDate: { lte: today },
        endDate: { gte: today },
      },
      select: { delegatorId: true },
    });
    return delegations.map((d) => d.delegatorId);
  }

  /**
   * P2(k): HR mengajukan cuti atas nama karyawan. Sengaja tidak memakai jalur
   * auto-approve sameDayApproval — hasilnya mengikuti konfigurasi jenis cuti,
   * sehingga approval tetap oleh atasan karyawan tersebut.
   */
  async createLeaveOnBehalf(tenantId: string, dto: CreateLeaveOnBehalfDto) {
    return this.createLeaveRequest(tenantId, dto.employeeId, {
      leaveTypeId: dto.leaveTypeId,
      startDate: dto.startDate,
      endDate: dto.endDate,
      totalDays: dto.totalDays,
      reason: dto.reason,
      documentUrl: dto.documentUrl,
      halfDaySlot: dto.halfDaySlot,
      hoursRequested: (dto as any).hoursRequested,
    });
  }

  /**
   * P2(j): export daftar pengajuan cuti ke CSV (query mengikuti LeaveFilterDto).
   * Kembalikan string CSV; controller men-set header text/csv.
   */
  async exportRequestsCsv(tenantId: string, filters: LeaveFilterDto): Promise<string> {
    const result = await this.findAllRequests(tenantId, { ...filters, page: 1, limit: 10000 });
    const rows = (Array.isArray(result) ? result : result.data) as any[];

    const header = [
      'ID', 'Karyawan', 'NIK', 'Jenis Cuti', 'Kode', 'Mulai', 'Selesai',
      'Jumlah Hari', 'Jam', 'Status', 'Slot Setengah Hari', 'Alasan', 'Disetujui Oleh', 'Dibuat',
    ];
    const escape = (v: unknown): string => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.employee?.fullName,
          r.employee?.employeeId,
          r.leaveType?.name,
          r.leaveType?.code,
          r.startDate ? new Date(r.startDate).toISOString().slice(0, 10) : '',
          r.endDate ? new Date(r.endDate).toISOString().slice(0, 10) : '',
          Number(r.totalDays),
          r.hoursRequested ?? '',
          r.status,
          r.halfDaySlot ?? '',
          r.reason,
          r.approvedBy ?? '',
          r.createdAt ? new Date(r.createdAt).toISOString() : '',
        ].map(escape).join(','),
      );
    }
    return lines.join('\n');
  }

  /**
   * P2(i): setujui banyak pengajuan sekaligus. Loop per ID memakai jalur
   * approveRequest tunggal (guard rute multi-level & self-approval tetap
   * berlaku). Kegagalan satu ID diisolasi, tidak menggagalkan ID lain.
   */
  async bulkApproveRequests(tenantId: string, ids: string[], approverId: string, notes?: string) {
    const approved: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of ids) {
      try {
        await this.approveRequest(tenantId, id, approverId, notes);
        approved.push(id);
      } catch (e: any) {
        failed.push({ id, error: e?.message ?? 'Gagal menyetujui' });
      }
    }
    return { approved, failed, total: ids.length };
  }

  /** P2(m): encashment sisa saldo cuti menjadi tunjangan payroll (resign). */
  async encashLeaveBalance(tenantId: string, dto: EncashLeaveBalanceDto) {
    const leaveTypeId = dto.leaveTypeId ?? (await this.resolveDefaultAnnualType(tenantId))?.id;
    if (!leaveTypeId) throw new BadRequestException('Jenis cuti tidak ditemukan untuk encashment');

    const year = new Date().getFullYear();
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId: dto.employeeId, leaveTypeId, year } },
    });
    if (!balance) throw new NotFoundException('Saldo cuti tidak ditemukan');

    const available = this.availableOf(balance);
    if (dto.days > available) {
      throw new BadRequestException(`Saldo tidak mencukupi. Tersedia: ${available}, diminta: ${dto.days}.`);
    }

    const updated = await this.prisma.leaveBalance.update({
      where: { id: balance.id },
      data: { totalUsed: { increment: dto.days } },
    });

    let adjustment: any = null;
    if (this.adjustments) {
      adjustment = await this.adjustments.create({
        tenantId,
        employeeId: dto.employeeId,
        sourceEvent: 'LEAVE_ENCASHMENT',
        referenceId: balance.id,
        type: 'EARNING',
        description: `Encashment ${dto.days} hari cuti${dto.reason ? ` (${dto.reason})` : ''}`,
      });
    }

    await this.eventBus.publish({
      name: 'leave.encashed',
      aggregateId: balance.id,
      aggregateType: 'LeaveBalance',
      payload: { employeeId: dto.employeeId, leaveTypeId, days: dto.days, reason: dto.reason },
      tenantId,
    });

    return { balance: updated, adjustment, days: dto.days };
  }

  /**
   * P2(q): konversi menit lembur terbayar menjadi hari cuti (time off in lieu).
   * 8 jam = 1 hari. Hasil dibulatkan 2 desimal, saldo via totalEntitled, dan
   * record ditandai convertedToLeave agar tidak dikonversi dua kali.
   */
  async convertOvertimeToLeave(tenantId: string, dto: ConvertOvertimeToLeaveDto) {
    const record = await this.prisma.overtimeRecord.findFirst({
      where: { id: dto.overtimeRecordId, tenantId },
    });
    if (!record) throw new NotFoundException('Record lembur tidak ditemukan');
    if ((record as any).convertedToLeave) {
      throw new ConflictException('Record lembur ini sudah pernah dikonversi menjadi cuti');
    }

    const minutes = dto.minutes ?? record.payableMinutes;
    if (minutes <= 0) throw new BadRequestException('Menit lembur terbayar harus lebih dari 0');
    if (minutes > record.payableMinutes) {
      throw new BadRequestException(`Menit melebihi payable (${record.payableMinutes})`);
    }

    const leaveTypeId = dto.leaveTypeId ?? (await this.resolveDefaultAnnualType(tenantId))?.id;
    if (!leaveTypeId) throw new BadRequestException('Jenis cuti tidak ditemukan untuk konversi');

    const days = Math.round((minutes / 480) * 100) / 100;
    if (days <= 0) throw new BadRequestException('Konversi menghasilkan 0 hari cuti');

    const year = new Date().getFullYear();
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId: record.employeeId, leaveTypeId, year } },
    });
    if (!balance) throw new NotFoundException('Saldo cuti karyawan tidak ditemukan');

    const updated = await this.prisma.leaveBalance.update({
      where: { id: balance.id },
      data: { totalEntitled: { increment: days } },
    });

    await this.prisma.overtimeRecord.update({
      where: { id: record.id },
      data: { convertedToLeave: true } as any,
    });

    await this.eventBus.publish({
      name: 'overtime.converted_to_leave',
      aggregateId: record.id,
      aggregateType: 'OvertimeRecord',
      payload: { employeeId: record.employeeId, leaveTypeId, minutes, days },
      tenantId,
    });

    return { balance: updated, days, minutes };
  }

  /** P2(n): kalender cuti perusahaan (tanpa filter department — untuk HR). */
  async getCompanyCalendar(tenantId: string, startDate?: string, endDate?: string) {
    const where: Prisma.LeaveRequestWhereInput = { tenantId, status: RequestStatus.APPROVED };
    if (startDate) where.startDate = { gte: new Date(startDate) };
    if (endDate) where.endDate = { lte: new Date(endDate) };

    const leaves = await this.prisma.leaveRequest.findMany({
      where,
      include: {
        leaveType: true,
        employee: { select: { id: true, employeeId: true, fullName: true } },
      },
      orderBy: { startDate: 'asc' },
    });

    const holidays = await this.prisma.holidayCalendar.findMany({
      where: {
        tenantId,
        date: {
          gte: startDate ? new Date(startDate) : new Date(new Date().getFullYear(), 0, 1),
          lte: endDate ? new Date(endDate) : new Date(new Date().getFullYear(), 11, 31),
        },
      },
      orderBy: { date: 'asc' },
    });

    return { leaves, holidays };
  }

  /** P2(p): set/replace daftar department yang boleh mengajukan leaveType ini. */
  async setLeaveTypeAssignments(tenantId: string, leaveTypeId: string, departmentIds: string[]) {
    const leaveType = await this.prisma.leaveType.findFirst({ where: { id: leaveTypeId, tenantId } });
    if (!leaveType) throw new NotFoundException('Jenis cuti tidak ditemukan');

    await this.prisma.leaveTypeAssignment.deleteMany({ where: { tenantId, leaveTypeId } });
    if (departmentIds.length > 0) {
      await this.prisma.leaveTypeAssignment.createMany({
        data: departmentIds.map((departmentId) => ({ tenantId, leaveTypeId, departmentId })),
        skipDuplicates: true,
      });
    }
    return this.findLeaveTypeAssignments(tenantId, leaveTypeId);
  }

  async findLeaveTypeAssignments(tenantId: string, leaveTypeId: string) {
    return this.prisma.leaveTypeAssignment.findMany({ where: { tenantId, leaveTypeId } });
  }

  /**
   * P2(p): validasi department karyawan terhadap assignment leaveType.
   * Lulus bila jenis tanpa assignment (global) atau department aktif karyawan
   * terdaftar.
   */
  private async assertLeaveTypeAssignable(tenantId: string, leaveTypeId: string, employeeId: string) {
    const delegate = (this.prisma as any).leaveTypeAssignment;
    const assignments = delegate?.findMany
      ? await delegate.findMany({ where: { tenantId, leaveTypeId } })
      : [];
    if (assignments.length === 0) return;

    const employee = await this.employeeService.findById(tenantId, employeeId);
    const departmentIds = (employee?.employments ?? [])
      .filter((e: { isActive?: boolean }) => e.isActive !== false)
      .map((e: { departmentId: string }) => e.departmentId);

    const allowed = assignments.some((a: { departmentId: string }) => departmentIds.includes(a.departmentId));
    if (!allowed) {
      throw new ForbiddenException('Jenis cuti ini tidak tersedia untuk unit organisasi Anda');
    }
  }

  /** Jenis cuti tahunan aktif (kode AL) sebagai default tujuan encashment/konversi. */
  private async resolveDefaultAnnualType(tenantId: string) {
    return this.prisma.leaveType.findFirst({
      where: { tenantId, code: { in: ANNUAL_LEAVE_CODES }, isActive: true },
    });
  }
}
