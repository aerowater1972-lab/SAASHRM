import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { DomainEventType } from '@modules/shared/events/event-registry';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { CreateJobPostingDto, PostingChannel } from '../dto/create-job-posting.dto';
import { JobPostingListQueryDto } from '../dto/job-posting-list-query.dto';
import { Prisma, PostingStatus, JobPosting } from '@prisma/client';

@Injectable()
export class JobPostingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
  ) {}

  async create(tenantId: string, dto: CreateJobPostingDto) {
    return this.prisma.jobPosting.create({
      data: {
        tenantId,
        positionId: dto.positionId,
        title: dto.title,
        description: dto.description,
        requirements: dto.requirements,
        responsibilities: dto.responsibilities,
        minSalary: dto.minSalary,
        maxSalary: dto.maxSalary,
        employmentType: dto.employmentType,
        location: dto.location,
        closingDate: dto.closingDate ? new Date(dto.closingDate) : null,
        slots: dto.slots ?? 1,
        requisitionId: dto.requisitionId,
      },
    });
  }

  async findAll(
    tenantId: string,
    filters: JobPostingListQueryDto,
  ): Promise<JobPosting[] | Paginated<JobPosting>> {
    const where: Prisma.JobPostingWhereInput = { tenantId };

    if (filters.status) {
      where.status = filters.status;
    }

    const term = filters.q ?? filters.search;
    if (term) {
      const s = term;
      where.OR = [
        { title: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
      ];
    }

    return paginate(
      this.prisma.jobPosting,
      {
        where,
        include: {
          applications: {
            select: { id: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
      filters.page,
      filters.limit,
    );
  }

  async findOne(tenantId: string, id: string) {
    const posting = await this.prisma.jobPosting.findFirst({
      where: { id, tenantId },
      include: {
        applications: {
          include: {
            candidate: {
              select: { id: true, firstName: true, lastName: true, email: true },
            },
          },
          orderBy: { appliedAt: 'desc' },
        },
      },
    });
    if (!posting) {
      throw new NotFoundException('Job posting not found');
    }
    return posting;
  }

  async update(tenantId: string, id: string, dto: Partial<CreateJobPostingDto>) {
    await this.findOne(tenantId, id);
    return this.prisma.jobPosting.update({
      where: { id },
      data: {
        ...dto,
        minSalary: dto.minSalary,
        maxSalary: dto.maxSalary,
        slots: dto.slots,
      },
    });
  }

  async publish(tenantId: string, id: string, changedBy?: string) {
    const posting = await this.findOne(tenantId, id);
    if (posting.status !== PostingStatus.DRAFT) {
      throw new BadRequestException('Only draft postings can be published');
    }

    // BR-01: a posting tied to a job requisition may only be published once
    // that requisition has been approved.
    if (posting.requisitionId) {
      const requisition = await this.prisma.jobRequisition.findFirst({
        where: { id: posting.requisitionId, tenantId },
        select: { id: true, status: true },
      });
      if (!requisition) {
        throw new NotFoundException('Linked job requisition not found');
      }
      if (requisition.status !== 'approved') {
        throw new BadRequestException(
          `Cannot publish: job requisition is '${requisition.status}', expected 'approved'`,
        );
      }
    }

    const updated = await this.prisma.jobPosting.update({
      where: { id },
      data: { status: PostingStatus.PUBLISHED, postedAt: new Date() },
    });

    // Activity log (Talenta menu 5).
    await this.eventBus.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.jobPosting',
        entityId: id,
        action: 'PUBLISH',
        changedBy: changedBy || 'system',
        diff: { old: { status: PostingStatus.DRAFT }, new: { status: PostingStatus.PUBLISHED } },
        tenantId,
      },
      { aggregateId: id, tenantId, userId: changedBy || 'system' },
    );

    return updated;
  }

  async close(tenantId: string, id: string, changedBy?: string) {
    const posting = await this.findOne(tenantId, id);
    if (posting.status === PostingStatus.CLOSED) {
      throw new BadRequestException('Job posting is already closed');
    }
    const updated = await this.prisma.jobPosting.update({
      where: { id },
      data: { status: PostingStatus.CLOSED, closedAt: new Date() },
    });

    // Activity log (Talenta menu 5).
    await this.eventBus.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.jobPosting',
        entityId: id,
        action: 'CLOSE',
        changedBy: changedBy || 'system',
        diff: { old: { status: posting.status }, new: { status: PostingStatus.CLOSED } },
        tenantId,
      },
      { aggregateId: id, tenantId, userId: changedBy || 'system' },
    );


    return updated;
  }

  /** Talenta multi-portal publish: publikasikan ke saluran channels (career, LinkedIn, JobStreet, jobboard, referral). */
  async publishMultiPortal(
    tenantId: string,
    id: string,
    channels: PostingChannel[],
    changedBy?: string,
  ) {
    const posting = await this.findOne(tenantId, id);
    if (posting.status !== PostingStatus.DRAFT) {
      throw new BadRequestException('Only draft postings can be published');
    }
    if (posting.requisitionId) {
      const requisition = await this.prisma.jobRequisition.findFirst({
        where: { id: posting.requisitionId, tenantId },
        select: { id: true, status: true },
      });
      if (!requisition) {
        throw new NotFoundException('Linked job requisition not found');
      }
      if (requisition.status !== 'approved') {
        throw new BadRequestException(
          `Cannot publish: job requisition is '${requisition.status}', expected 'approved'`,
        );
      }
    }
    if (!channels || channels.length === 0) {
      throw new BadRequestException('channels must contain at least one channel');
    }

    const updated = await this.prisma.jobPosting.update({
      where: { id },
      data: { status: PostingStatus.PUBLISHED, postedAt: new Date(), channels },
    });

    await this.eventBus.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.jobPosting',
        entityId: id,
        action: 'MULTIPORTAL_PUBLISH',
        changedBy: changedBy || 'system',
        diff: {
          old: { status: PostingStatus.DRAFT, channels: posting.channels },
          new: { status: PostingStatus.PUBLISHED, channels },
        },
        tenantId,
      },
      { aggregateId: id, tenantId, userId: changedBy || 'system' },
    );

    return updated;
  }

  /** Talenta share token: generate unique invite/apply link for a published job. */
  async generateShareToken(tenantId: string, id: string, changedBy?: string) {
    const posting = await this.findOne(tenantId, id);
    if (posting.status !== PostingStatus.PUBLISHED) {
      throw new BadRequestException('Only published postings can share');
    }
    if (posting.shareToken) {
      return { shareToken: posting.shareToken };
    }

    const token =
      'share_' +
      Math.random()
        .toString(36)
        .replace(/[^a-z0-9]+/g, '')
        .substring(0, 16);
    const updated = await this.prisma.jobPosting.update({
      where: { id },
      data: { shareToken: token },
    });

    await this.eventBus.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.jobPosting',
        entityId: id,
        action: 'SHARE_TOKEN_GENERATED',
        changedBy: changedBy || 'system',
        diff: { old: { shareToken: null }, new: { shareToken: token } },
        tenantId,
      },
      { aggregateId: id, tenantId, userId: changedBy || 'system' },
    );

    return {
      shareToken: token,
      postingUrl:
        `${process.env.CAREER_PORTAL_BASE_URL || 'https://career.example.com'}/apply/${token}`,
    };
  }
}
