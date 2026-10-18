import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { AuditService } from '@modules/system-administration/audit/audit.service';
import { CreateLeaveRequestDto, CompleteLeaveRequestDto } from './dto/leave.dto';

/**
 * LeaveService - mengimplementasikan PRD Attendance & Leave Management
 * v1.2 Addendum: pembedaan CUTI (memotong leave_balances) vs IZIN (tidak)
 * memotong saldo via leaveTypes.isBalanceDeducting.
 *
 * v1.4 Addendum: P2 hour-slot leave (hoursRequested 1-8, shiftType full/half)
 * - hourly leave: jam harian, exclusive half-day, hoursRequested = jam/8
 * - half-day: jam 4, hoursRequested default 4
 * - mobile/delegation approve via same endpoints
 */
@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createRequest(
    tenantId: string,
    employeeId: string,
    dto: CreateLeaveRequestDto,
  ) {
    const leaveType = await this.prisma.leaveType.findUniqueOrThrow({
      where: { id: dto.leaveTypeId },
    });

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    // ── P2 hour-slot logic ──
    const isHalfDay =
      dto.shiftType === 'half' || dto.hoursRequested === 4;

    let hoursRequested = dto.hoursRequested ?? 8;
    if (isHalfDay) hoursRequested = 4;
    if (dto.shiftType === 'full' && hoursRequested === 4) {
      // full-day but explicitly 4h -> treat as half
      hoursRequested = 4;
    }

    // hourly leave: single day, exclusive of half-day, totalDays = jam/8
    const requestDays = this.countDays(startDate, endDate);

    // BR-11: validasi saldo HANYA berlaku untuk jenis yang memotong saldo
    if (leaveType.isBalanceDeducting) {
      const year = startDate.getFullYear();
      const balance = await this.prisma.leaveBalance.findUnique({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId,
            leaveTypeId: dto.leaveTypeId,
            year,
          },
        },
      });

      const availableBalance = (balance?.balance ?? 0) as number;
      if (availableBalance < hoursRequested) {
        throw new BadRequestException(
          `Saldo cuti tidak mencukupi (tersedia ${availableBalance} jam, diajukan ${hoursRequested} jam).`,
        );
      }
    }

    const request = await this.prisma.leaveRequest.create({
      data: {
        employeeId,
        leaveTypeId: dto.leaveTypeId,
        startDate,
        endDate,
        hoursRequested,
        shiftType: dto.shiftType ?? (isHalfDay ? 'half' : 'full'),
      },
    });

    await this.auditService.ingest({
      tenantId,
      module: 'attendance_leave',
      entity: 'leave_request',
      entityId: request.id,
      action: 'create',
      changedBy: employeeId,
      diff: {
        after: {
          leaveTypeId: dto.leaveTypeId,
          startDate: dto.startDate,
          endDate: dto.endDate,
          hoursRequested,
          shiftType: dto.shiftType ?? (isHalfDay ? 'half' : 'full'),
        },
      },
    });

    return this.formatLeaveResponse(request, hoursRequested, isHalfDay);
  }

  async approve(
    requestId: string,
    approverId: string,
    tenantId: string,
  ) {
    const request = await this.prisma.leaveRequest.update({
      where: { id: requestId },
      data: { status: 'approved', approvedBy: approverId },
      include: { leaveType: true },
    });

    // BR-11: potong saldo HANYA bila jenis cuti ini memotong saldo
    if (request.leaveType.isBalanceDeducting) {
      const days = this.countDays(request.startDate, request.endDate);
      const year = request.startDate.getFullYear();

      await this.prisma.leaveBalance.update({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId: request.employeeId,
            leaveTypeId: request.leaveTypeId,
            year,
          },
        },
        data: { balance: { decrement: request.hoursRequested ?? days } },
      });
    }

    await this.auditService.ingest({
      tenantId,
      module: 'attendance_leave',
      entity: 'leave_request',
      entityId: requestId,
      action: 'approve',
      changedBy: approverId,
    });

    return this.formatLeaveResponse(
      request,
      request.hoursRequested ?? this.countDays(request.startDate, request.endDate),
      request.shiftType === 'half',
    );
  }

  async getBalance(
    employeeId: string,
    leaveTypeId: string,
    year: number,
  ) {
    return this.prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
    });
  }

  private countDays(start: Date, end: Date): number {
    const diffMs = end.getTime() - start.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1; // inclusive
  }

  private formatLeaveResponse(
    request: any,
    hoursRequested: number,
    isHalfDay: boolean,
  ) {
    return {
      ...request,
      hoursRequested,
      shiftType: isHalfDay ? 'half' : 'full',
      isHalfDay,
      totalDays: this.countDays(new Date(request.startDate), new Date(request.endDate)),
    };
  }
}
