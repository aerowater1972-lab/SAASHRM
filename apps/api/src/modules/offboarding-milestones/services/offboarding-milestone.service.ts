import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { OffboardingMilestone, TaskStatus, OffboardingCategory } from '@prisma/client';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { CreateOffboardingMilestoneDto, UpdateOffboardingMilestoneDto, CompleteMilestoneDto } from '../dto/create-offboarding-milestone.dto';

@Injectable()
export class OffboardingMilestoneService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string, resignationId?: string, status?: TaskStatus) {
    const where: any = { tenantId };
    if (resignationId) where.resignationId = resignationId;
    if (status) where.status = status;

    return (await paginate<OffboardingMilestone>(
      this.prisma.offboardingMilestone,
      {
        where,
        orderBy: { milestoneDate: 'asc' },
        include: {
          resignation: {
            select: { id: true, employeeId: true, status: true, effectiveDate: true }
          }
        }
      },
      1,
      20
    )) as Paginated<OffboardingMilestone>;
  }

  async findOne(tenantId: string, id: string) {
    const milestone = await this.prisma.offboardingMilestone.findFirst({
      where: { id, tenantId },
      include: {
        resignation: { select: { id: true, employeeId: true, status: true, effectiveDate: true } }
      }
    });
    if (!milestone) throw new NotFoundException('Offboarding milestone not found');
    return milestone;
  }

  async findByResignation(tenantId: string, resignationId: string) {
    return this.findAll(tenantId, resignationId);
  }

  async create(tenantId: string, resignationId: string, dto: CreateOffboardingMilestoneDto) {
    const resignation = await this.prisma.resignationRequest.findFirst({
      where: { id: resignationId, tenantId },
      select: { id: true, employeeId: true, status: true }
    });
    if (!resignation) throw new NotFoundException('Resignation request not found');
    if (resignation.status !== 'APPROVED') {
      throw new BadRequestException('Resignation must be APPROVED before creating milestones');
    }

    return this.prisma.offboardingMilestone.create({
      data: {
        tenantId,
        resignationId,
        employeeId: resignation.employeeId,
        taskName: dto.taskName,
        category: dto.category,
        details: dto.details,
        milestoneDate: dto.milestoneDate,
        assignedTo: dto.assignedTo,
      },
      include: { resignation: { select: { id: true, employeeId: true } } }
    });
  }

  async bulkCreate(tenantId: string, resignationId: string, milestones: CreateOffboardingMilestoneDto[]) {
    return Promise.all(milestones.map((m) => this.create(tenantId, resignationId, m)));
  }

  async update(tenantId: string, id: string, dto: UpdateOffboardingMilestoneDto) {
    const existing = await this.findOne(tenantId, id);
    const updates: any = {};
    if (dto.taskName !== undefined) updates.taskName = dto.taskName;
    if (dto.category !== undefined) updates.category = dto.category;
    if (dto.details !== undefined) updates.details = dto.details;
    if (dto.milestoneDate !== undefined) updates.milestoneDate = new Date(dto.milestoneDate);
    if (dto.assignedTo !== undefined) updates.assignedTo = dto.assignedTo;
    if (dto.relatedResignationId !== undefined) updates.resignationId = dto.relatedResignationId;

    return this.prisma.offboardingMilestone.update({
      where: { id },
      data: updates
    });
  }

  async complete(tenantId: string, milestoneId: string, dto: CompleteMilestoneDto) {
    const milestone = await this.findOne(tenantId, milestoneId);
    if (milestone.status === TaskStatus.COMPLETED) {
      throw new BadRequestException('Milestone already completed');
    }
    return this.prisma.offboardingMilestone.update({
      where: { id: milestoneId },
      data: {
        status: TaskStatus.COMPLETED,
        completedAt: new Date(),
        completedBy: dto.completedBy,
        notes: dto.completionNotes,
      }
    });
  }

  async delete(tenantId: string, id: string) {
    const milestone = await this.findOne(tenantId, id);
    return this.prisma.offboardingMilestone.delete({ where: { id } });
  }

  async generateDefaultMilestones(tenantId: string, resignationId: string) {
    const resignation = await this.prisma.resignationRequest.findFirst({
      where: { id: resignationId, tenantId },
      select: { type: true, effectiveDate: true }
    });
    if (!resignation) throw new NotFoundException('Resignation not found');

    const daysBefore = resignation.type === 'TERMINATION' ? 7 : 3;
    const milestones: CreateOffboardingMilestoneDto[] = [
      {
        taskName: 'Hapus akses sistem (email, aplikasi)',
        category: OffboardingCategory.ACCOUNT,
        details: 'Akses sistem HR, email, dan aplikasi perusahaan dihapus sesuai ' + daysBefore + ' hari sebelum effective date',
        milestoneDate: new Date(new Date(resignation.effectiveDate).getTime() - daysBefore * 86400000),
        assignedTo: 'IT',
        relatedResignationId: resignationId,
      },
      {
        taskName: 'Kembalikan aset perusahaan (laptop, handphone, kartu akses)',
        category: OffboardingCategory.ASSET,
        details: 'Karyawan wajib mengembalikan seluruh aset perusahaan',
        milestoneDate: new Date(new Date(resignation.effectiveDate).getTime() - 1 * 86400000),
        assignedTo: 'Asset Management',
        relatedResignationId: resignationId,
      },
      {
        taskName: 'Verifikasi pengembalian aset',
        category: OffboardingCategory.ASSET,
        details: 'HR/Asset melakukan verifikasi pengembalian aset',
        milestoneDate: new Date(resignation.effectiveDate),
        assignedTo: 'Asset Management',
        relatedResignationId: resignationId,
      },
      {
        taskName: 'Final settlement gaji & pesangon',
        category: OffboardingCategory.FINANCE,
        details: 'Proses pembayaran final settlement, pesangon, dan tunjangan akhir',
        milestoneDate: new Date(resignation.effectiveDate),
        assignedTo: 'Finance',
        relatedResignationId: resignationId,
      },
      {
        taskName: 'Selesaikan exit interview',
        category: OffboardingCategory.OTHER,
        details: 'HR atau manager menyelesaikan exit interview',
        milestoneDate: new Date(resignation.effectiveDate),
        assignedTo: 'HR',
        relatedResignationId: resignationId,
      },
      {
        taskName: 'Arsipkan data karyawan (compliance)',
        category: OffboardingCategory.OTHER,
        details: 'Penting: prosedur pengarsipan data sesuai regulasi terkait',
        milestoneDate: new Date(new Date(resignation.effectiveDate).getTime() + 7 * 86400000),
        assignedTo: 'HR',
        relatedResignationId: resignationId,
      },
    ];

    // Assign order index
    return this.bulkCreate(tenantId, resignationId, milestones.map((m, i) => ({ ...m, orderIndex: i })));
  }
}
