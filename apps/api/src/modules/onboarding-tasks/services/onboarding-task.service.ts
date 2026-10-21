import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { OnboardingTask, OnboardingTaskStatus, OnboardingOwnerTeam } from '@prisma/client';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { CreateOnboardingTaskDto, UpdateOnboardingTaskDto, CompleteOnboardingTaskDto } from '../dto/create-onboarding-task.dto';

@Injectable()
export class OnboardingTaskService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tenantId: string, employeeId?: string, status?: OnboardingTaskStatus) {
    const where: any = { tenantId };
    if (employeeId) where.employeeId = employeeId;
    if (status) where.status = status;

    return (await paginate<OnboardingTask>(
      this.prisma.onboardingTask,
      {
        where,
        orderBy: { createdAt: 'asc' },
        include: {
          employee: {
            select: { id: true, employeeId: true, fullName: true, email: true }
          }
        }
      },
      1,
      20
    )) as Paginated<OnboardingTask>;
  }

  async findOne(tenantId: string, id: string) {
    const task = await this.prisma.onboardingTask.findFirst({
      where: { id, tenantId },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true } }
      }
    });
    if (!task) throw new NotFoundException('Onboarding task not found');
    return task;
  }

  async create(tenantId: string, employeeId: string, dto: CreateOnboardingTaskDto) {
    // Ensure employee exists
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId, tenantId },
      select: { id: true }
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    return this.prisma.onboardingTask.create({
      data: {
        tenantId,
        employeeId,
        title: dto.title,
        description: dto.description,
        ownerTeam: dto.ownerTeam,
        ownerEmployeeId: dto.ownerEmployeeId,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true } }
      }
    });
  }

  async bulkCreate(tenantId: string, employeeId: string, tasks: CreateOnboardingTaskDto[]) {
    const processed = await Promise.all(
      tasks.map(async (dto) => this.create(tenantId, employeeId, dto))
    );
    return processed;
  }

  async update(tenantId: string, id: string, dto: UpdateOnboardingTaskDto) {
    const existing = await this.findOne(tenantId, id);
    return this.prisma.onboardingTask.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        ownerTeam: dto.ownerTeam,
        ownerEmployeeId: dto.ownerEmployeeId,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      }
    });
  }

  async complete(tenantId: string, taskId: string, dto: CompleteOnboardingTaskDto) {
    const task = await this.findOne(tenantId, taskId);
    if (task.status === OnboardingTaskStatus.DONE) {
      throw new BadRequestException('Task already completed');
    }
    return this.prisma.onboardingTask.update({
      where: { id: taskId },
      data: {
        status: OnboardingTaskStatus.DONE,
        completedBy: dto.completedBy,
        completedAt: new Date(),
      }
    });
  }

  async delete(tenantId: string, id: string) {
    const task = await this.findOne(tenantId, id);
    return this.prisma.onboardingTask.delete({
      where: { id }
    });
  }

  async bulkComplete(tenantId: string, employeeId: string, taskIds: string[]) {
    return this.prisma.onboardingTask.updateMany({
      where: {
        id: { in: taskIds },
        employeeId,
        tenantId,
        status: OnboardingTaskStatus.PENDING,
      },
      data: {
        status: OnboardingTaskStatus.DONE,
        completedBy: 'SYSTEM',
        completedAt: new Date(),
      }
    });
  }

  async getByEmployee(tenantId: string, employeeId: string, status?: OnboardingTaskStatus) {
    return this.findAll(tenantId, employeeId, status);
  }

  async getByEmployeeWithCompletionRate(tenantId: string, employeeId: string) {
    const [tasks, totalDone] = await Promise.all([
      this.findAll(tenantId, employeeId),
      this.prisma.onboardingTask.count({
        where: { employeeId, tenantId, status: OnboardingTaskStatus.DONE }
      })
    ]);
    const total = Array.isArray(tasks) ? tasks.length : tasks.data.length;
    return {
      employeeId,
      total,
      done: totalDone,
      pending: total - totalDone,
      completionRate: total > 0 ? Math.round((totalDone / total) * 100) : 0,
    };
  }
}
