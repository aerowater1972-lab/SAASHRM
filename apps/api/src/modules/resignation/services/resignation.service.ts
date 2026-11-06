import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { DomainEventType } from '@modules/shared/events/event-registry';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EmployeeService } from '@modules/employee/services/employee.service';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { Prisma, RequestStatus, TaskStatus, EmployeeStatus, ResignationRequest } from '@prisma/client';
import { CreateResignationDto, ResignationFilterDto } from '../dto/create-resignation.dto';
import { CreateExitInterviewDto } from '../dto/create-exit-interview.dto';
import { CreateOffboardingTaskDto } from '../dto/create-offboarding-task.dto';
import { UpsertFinalSettlementDto } from '../dto/final-settlement.dto';

@Injectable()
export class ResignationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly employeeService: EmployeeService,
    private readonly workflow: WorkflowEngineService,
  ) {}

  async create(tenantId: string, employeeId: string, dto: CreateResignationDto) {
    const employee = await this.employeeService.findById(tenantId, employeeId);

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    if (employee.status !== EmployeeStatus.ACTIVE) {
      throw new BadRequestException('Only active employees can submit a resignation');
    }

    // UU 13/2003 Art 162(3): pengunduran diri sukarela wajib pemberitahuan
    // tertulis >= 30 hari sebelum tanggal efektif berhenti.
    if (dto.type === 'RESIGNATION') {
      const noticeMs = new Date(dto.effectiveDate).getTime() - new Date(dto.resignationDate).getTime();
      if (Number.isNaN(noticeMs) || noticeMs < 30 * 86400000) {
        throw new BadRequestException(
          'Pengunduran diri wajib diajukan minimal 30 hari sebelum tanggal efektif (UU 13/2003).',
        );
      }
    }

    const request = await this.prisma.resignationRequest.create({
      data: {
        tenantId,
        employeeId,
        type: dto.type,
        reason: dto.reason,
        resignationDate: new Date(dto.resignationDate),
        effectiveDate: new Date(dto.effectiveDate),
      },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true, email: true } },
      },
    });

    await this.eventBus.publish({
      name: 'resignation.requested',
      aggregateId: request.id,
      aggregateType: 'ResignationRequest',
      payload: { employeeId, type: dto.type, effectiveDate: dto.effectiveDate },
      tenantId,
      userId: employeeId,
    });

    return request;
  }

  async findAll(tenantId: string, filters: ResignationFilterDto): Promise<ResignationRequest[] | Paginated<ResignationRequest>> {
    const where: Prisma.ResignationRequestWhereInput = { tenantId };

    if (filters.employeeId) {
      where.employeeId = filters.employeeId;
    }

    if (filters.status) {
      where.status = filters.status as RequestStatus;
    }

    const term = filters.q ?? (filters as any).search;
    if (term) {
      where.OR = [
        { employee: { fullName: { contains: term, mode: 'insensitive' } } },
        { employee: { employeeId: { contains: term, mode: 'insensitive' } } },
      ];
    }

    return paginate(
      this.prisma.resignationRequest,
      {
        where,
        include: {
          employee: { select: { id: true, employeeId: true, fullName: true, email: true } },
          exitInterview: true,
          offboardingTasks: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      filters.page,
      filters.limit,
    );
  }

  async findOne(tenantId: string, id: string) {
    const request = await this.prisma.resignationRequest.findFirst({
      where: { id, tenantId },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true, email: true } },
        exitInterview: true,
        offboardingTasks: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Resignation request not found');
    }

    return request;
  }

  async approve(tenantId: string, id: string, approverId: string) {
    const request = await this.findOne(tenantId, id);

    // Segregation of duties: cannot approve own resignation.
    const approver = await this.prisma.user.findUnique({ where: { id: approverId }, select: { employeeId: true } });
    if (approver?.employeeId && approver.employeeId === request.employeeId) {
      throw new ForbiddenException('Tidak dapat menyetujui pengajuan sendiri (segregation of duties)');
    }

    const transition = this.workflow.transition('resignation', request.status, 'APPROVE');

    const updated = await this.prisma.resignationRequest.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true, email: true } },
        exitInterview: true,
        offboardingTasks: true,
      },
    });

    await this.eventBus.publish({
      name: 'resignation.approved',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { employeeId: request.employeeId, approverId },
      tenantId,
      userId: approverId,
    });

    return updated;
  }

  async reject(tenantId: string, id: string, reason: string) {
    const request = await this.findOne(tenantId, id);

    if (!reason) {
      throw new BadRequestException('Rejection reason is required');
    }

    const transition = this.workflow.transition('resignation', request.status, 'REJECT');

    const updated = await this.prisma.resignationRequest.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        rejectedReason: reason,
      },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true, email: true } },
        exitInterview: true,
        offboardingTasks: true,
      },
    });

    await this.eventBus.publish({
      name: 'resignation.rejected',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { employeeId: request.employeeId, reason },
      tenantId,
    });

    return updated;
  }

  async createExitInterview(tenantId: string, id: string, conductedBy: string, dto: CreateExitInterviewDto) {
    const request = await this.findOne(tenantId, id);

    if (request.status !== RequestStatus.APPROVED) {
      throw new BadRequestException('Exit interview can only be conducted for approved resignations');
    }

    if (request.exitInterview) {
      throw new BadRequestException('Exit interview already conducted for this resignation');
    }

    const interview = await this.prisma.exitInterview.create({
      data: {
        resignationId: id,
        reason: dto.reason,
        feedback: dto.feedback,
        wouldRecommend: dto.wouldRecommend,
        areasForImprovement: dto.areasForImprovement,
        conductedBy,
        conductedAt: new Date(),
      },
    });

    await this.eventBus.publish({
      name: 'exit.interview.completed',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { conductedBy },
      tenantId,
      userId: conductedBy,
    });

    return interview;
  }

  async getExitInterview(tenantId: string, id: string) {
    const request = await this.findOne(tenantId, id);

    if (!request.exitInterview) {
      throw new NotFoundException('Exit interview not found for this resignation');
    }

    return request.exitInterview;
  }

  async createTask(tenantId: string, id: string, dto: CreateOffboardingTaskDto) {
    await this.findOne(tenantId, id);

    const task = await this.prisma.offboardingTask.create({
      data: {
        resignationId: id,
        taskName: dto.taskName,
        assignedTo: dto.assignedTo,
        category: dto.category,
        notes: dto.notes,
      },
      include: {
        resignation: {
          select: { id: true, employeeId: true },
        },
      },
    });

    await this.eventBus.publish({
      name: 'offboarding.task.created',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { taskId: task.id, category: dto.category, assignedTo: dto.assignedTo },
      tenantId,
    });

    return task;
  }

  async getTasks(tenantId: string, id: string) {
    await this.findOne(tenantId, id);

    return this.prisma.offboardingTask.findMany({
      where: { resignationId: id },
      orderBy: { createdAt: 'asc' },
    });
  }

  async completeTask(tenantId: string, id: string, taskId: string) {
    await this.findOne(tenantId, id);

    const task = await this.prisma.offboardingTask.findFirst({
      where: { id: taskId, resignationId: id },
    });

    if (!task) {
      throw new NotFoundException('Offboarding task not found');
    }

    if (task.status === TaskStatus.COMPLETED) {
      throw new BadRequestException('Task is already completed');
    }

    const updated = await this.prisma.offboardingTask.update({
      where: { id: taskId },
      data: {
        status: TaskStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    await this.eventBus.publish({
      name: 'offboarding.task.completed',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { taskId, category: task.category },
      tenantId,
    });

    return updated;
  }

  async completeTaskById(tenantId: string, taskId: string) {
    const task = await this.prisma.offboardingTask.findFirst({
      where: { id: taskId },
    });

    if (!task) {
      throw new NotFoundException('Offboarding task not found');
    }

    return this.completeTask(tenantId, task.resignationId, taskId);
  }

  async offboard(tenantId: string, id: string) {
    const request = await this.findOne(tenantId, id);

    // UU 13/2003 Art 153: Larangan PHK wanita hamil, melahirkan, masa subur
    // Cek apakah karyawan perempuan dan sedang hamil/izin melahirkan/haid
    const employee = await this.prisma.employee.findFirst({
      where: { id: request.employeeId, tenantId },
      select: { gender: true },
    });

    if (employee?.gender === 'FEMALE') {
      // Cek cuti melahirkan/maternity yang sedang aktif (APPROVED)
      const maternityLeaveCodes = ['MATERNITY', 'ML', 'MELahirkan', 'HAID', 'MENSTRUASI'];
      const activeMaternityLeave = await this.prisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId: request.employeeId,
          status: 'APPROVED',
          leaveType: { code: { in: maternityLeaveCodes } },
          endDate: { gte: new Date() },
        },
        include: { leaveType: true },
      });

      if (activeMaternityLeave) {
        throw new ForbiddenException(
          `PHK dilarang untuk karyawan perempuan yang sedang ${activeMaternityLeave.leaveType.name} ` +
          `(UU 13/2003 Art 153). Selesaikan cuti terlebih dahulu.`,
        );
      }

      // Cek apakah ada data medis kehamilan di EmployeeMedical
      const medical = await this.prisma.employeeMedical.findFirst({
        where: { employeeId: request.employeeId },
        select: { notes: true },
      });
      if (medical?.notes && /hamil|pregnant|kehamilan/i.test(medical.notes)) {
        throw new ForbiddenException(
          'PHK dilarang untuk karyawan yang sedang hamil (UU 13/2003 Art 153).',
        );
      }
    }

    this.workflow.transition('resignation', request.status, 'OFFBOARD');

    const pendingTasks = await this.prisma.offboardingTask.findMany({
      where: { resignationId: id, status: TaskStatus.PENDING },
    });

    if (pendingTasks.length > 0) {
      throw new BadRequestException(
        `Complete all offboarding tasks first (${pendingTasks.length} pending)`,
      );
    }

    await this.employeeService.deactivate(tenantId, request.employeeId, request.effectiveDate);

    // Offboarding selesai = COMPLETED (berbeda dari CANCELLED = pembatalan).
    await this.prisma.resignationRequest.update({
      where: { id },
      data: { status: RequestStatus.COMPLETED },
    });

    // Jangan lewatkan settlement: buat draft bila belum ada agar Finance wajib mereview.
    // Tautkan pesangon: salin total case APPROVED/PAID terbaru karyawan ini
    // (modul Severance sengaja off-cycle) agar tidak diinput ulang manual.
    const existingSettlement = await this.prisma.finalSettlement.findFirst({
      where: { resignationId: id },
    });
    if (!existingSettlement) {
      let severanceAmount = 0;
      try {
        const sev = await (this.prisma as any).severanceCase.findFirst({
          where: {
            employeeId: request.employeeId,
            tenantId,
            status: { in: ['APPROVED', 'PAID'] },
          },
          orderBy: { createdAt: 'desc' },
        });
        severanceAmount = Math.max(0, Number(sev?.totalAmount || 0));
      } catch {
        // Tanpa case pesangon: draft tetap dibuat dengan nominal 0.
      }
      await this.prisma.finalSettlement.create({
        data: { resignationId: id, status: 'draft', severanceAmount } as any,
      });
    }

    await this.eventBus.publishTyped(DomainEventType.RESIGNATION_EFFECTIVE, {
      employeeId: request.employeeId,
      effectiveDate: request.effectiveDate.toISOString(),
      tenantId,
    }, { aggregateId: id, tenantId });

    await this.eventBus.publishTyped(
      DomainEventType.OFFBOARDING_COMPLETED,
      {
        resignationId: id,
        employeeId: request.employeeId,
        tenantId,
      },
      { aggregateId: id, tenantId },
    );

    await this.eventBus.publish({
      name: 'asset.return.requested',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { employeeId: request.employeeId },
      tenantId,
    });

    await this.eventBus.publish({
      name: 'account.deactivation.requested',
      aggregateId: id,
      aggregateType: 'ResignationRequest',
      payload: { employeeId: request.employeeId },
      tenantId,
    });

    return { message: 'Offboarding completed successfully', employeeId: request.employeeId };
  }

  async getFinalSettlement(tenantId: string, id: string) {
    await this.findOne(tenantId, id);
    const settlement = await this.prisma.finalSettlement.findFirst({
      where: { resignation: { id, tenantId } },
    });
    return settlement || null;
  }

  async upsertFinalSettlement(tenantId: string, id: string, dto: UpsertFinalSettlementDto) {
    await this.findOne(tenantId, id);
    const existing = await this.prisma.finalSettlement.findFirst({
      where: { resignation: { id, tenantId } },
    });

    const data = {
      unusedLeavePayout: dto.unusedLeavePayout ?? 0,
      severanceAmount: dto.severanceAmount ?? 0,
      loanDeduction: dto.loanDeduction ?? 0,
      netPayout: dto.netPayout ?? 0,
      status: dto.status ?? 'draft',
    };

    if (existing) {
      return this.prisma.finalSettlement.update({
        where: { id: existing.id },
        data,
      });
    }

    return this.prisma.finalSettlement.create({
      data: {
        resignationId: id,
        ...data,
      },
    });
  }
}
