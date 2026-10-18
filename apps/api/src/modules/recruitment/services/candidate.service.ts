import { Injectable, NotFoundException, ConflictException, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { DomainEventType } from '@modules/shared/events/event-registry';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { CreateCandidateDto } from '../dto/create-candidate.dto';
import { CandidateListQueryDto } from '../dto/candidate-list-query.dto';
import { ParseCvDto } from '../dto/assessment.dto';
import { Prisma, CandidateStatus, Candidate } from '@prisma/client';

@Injectable()
export class CandidateService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventBus?: EventBusService,
  ) {}

  async create(tenantId: string, dto: CreateCandidateDto) {
    const existing = await this.prisma.candidate.findFirst({
      where: { tenantId, email: dto.email },
    });
    if (existing && existing.deletedAt === null) {
      throw new ConflictException('Candidate with this email already exists');
    }

    return this.prisma.candidate.create({
      data: {
        tenantId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        resumeUrl: dto.resumeUrl,
        source: dto.source,
        currentCompany: dto.currentCompany,
        currentPosition: dto.currentPosition,
        notes: dto.notes,
      },
    });
  }

  async findAll(
    tenantId: string,
    filters: CandidateListQueryDto,
  ): Promise<Candidate[] | Paginated<Candidate>> {
    const where: Prisma.CandidateWhereInput = { tenantId, deletedAt: null };

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.source) {
      where.source = filters.source;
    }

    const term = filters.q ?? filters.search;
    if (term) {
      const s = term;
      where.OR = [
        { firstName: { contains: s, mode: 'insensitive' } },
        { lastName: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { currentCompany: { contains: s, mode: 'insensitive' } },
        { currentPosition: { contains: s, mode: 'insensitive' } },
      ];
    }

    return paginate(
      this.prisma.candidate,
      {
        where,
        include: {
          applications: {
            include: {
              jobPosting: {
                select: { id: true, title: true },
              },
            },
            orderBy: { appliedAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
      filters.page,
      filters.limit,
    );
  }

  async findOne(tenantId: string, id: string) {
    const candidate = await this.prisma.candidate.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        applications: {
          include: {
            jobPosting: {
              select: { id: true, title: true, status: true },
            },
          },
          orderBy: { appliedAt: 'desc' },
        },
      },
    });
    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }
    return candidate;
  }

  async update(tenantId: string, id: string, dto: Partial<CreateCandidateDto>) {
    await this.findOne(tenantId, id);
    return this.prisma.candidate.update({
      where: { id },
      data: dto,
    });
  }

  async apply(tenantId: string, candidateId: string, jobPostingId: string, expectedSalary?: number) {
    const candidate = await this.findOne(tenantId, candidateId);

    if ((candidate as any).status === CandidateStatus.HIRED) {
      throw new ConflictException('Hired candidates cannot apply to new jobs');
    }

    const activePipeline = await this.prisma.application.findFirst({
      where: {
        candidateId,
        status: { in: ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER'] as any },
      },
    });
    if (activePipeline) {
      throw new ConflictException(
        'Candidate already has an active application pipeline. Withdraw or complete it first.',
      );
    }

    const posting = await this.prisma.jobPosting.findFirst({
      where: { id: jobPostingId, tenantId },
    });
    if (!posting) {
      throw new NotFoundException('Job posting not found');
    }

    const existingApplication = await this.prisma.application.findFirst({
      where: { jobPostingId, candidateId },
    });
    if (existingApplication) {
      throw new ConflictException('Candidate has already applied to this job');
    }

    return this.prisma.application.create({
      data: {
        tenantId,
        jobPostingId,
        candidateId,
        expectedSalary,
      },
    });
  }

  /**
   * BR-05: configurable retention period (in months) for candidate PII after
   * a failed recruitment process. Defaults to 6 months; override via
   * CANDIDATE_RETENTION_MONTHS env (PRD allows 6-12 months).
   */
  getRetentionMonths(): number {
    const raw = process.env.CANDIDATE_RETENTION_MONTHS;
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? n : 6;
  }

  computePurgeAfter(from: Date = new Date()): Date {
    const d = new Date(from);
    d.setMonth(d.getMonth() + this.getRetentionMonths());
    return d;
  }

  /** Mark a rejected candidate for PII purge after the retention period. */
  async schedulePurge(tenantId: string, candidateId: string, now: Date = new Date()) {
    const candidate = await this.findOne(tenantId, candidateId);
    if (candidate.anonymizedAt) {
      return candidate;
    }
    return this.prisma.candidate.update({
      where: { id: candidateId },
      data: { purgeAfter: candidate.purgeAfter ?? this.computePurgeAfter(now) },
    });
  }

  /** Anonymize a single candidate's PII and delete their private documents. */
  async anonymizeCandidate(tenantId: string, candidateId: string, now: Date = new Date()) {
    const appIds = (
      await this.prisma.application.findMany({
        where: { candidateId },
        select: { id: true },
      })
    ).map((a) => a.id);

    if (appIds.length) {
      await this.prisma.onboardingDocument.deleteMany({
        where: { applicationId: { in: appIds } },
      });
    }

    await this.prisma.candidate.update({
      where: { id: candidateId },
      data: {
        firstName: 'ANONYMIZED',
        lastName: 'ANONYMIZED',
        email: `anonymized_${candidateId}@purged.local`,
        phone: null,
        resumeUrl: null,
        currentCompany: null,
        currentPosition: null,
        notes: null,
        anonymizedAt: now,
      },
    });

    return this.prisma.candidate.findUnique({ where: { id: candidateId } });
  }

  /**
   * BR-05: purge every rejected candidate whose retention window has elapsed.
   * Returns the number of candidates anonymized.
   */
  async purgeExpiredCandidates(now: Date = new Date()): Promise<number> {
    const expired = await this.prisma.candidate.findMany({
      where: {
        purgeAfter: { not: null, lte: now },
        anonymizedAt: null,
      },
      select: { id: true, tenantId: true },
    });

    for (const c of expired) {
      await this.anonymizeCandidate(c.tenantId, c.id, now);
    }

    return expired.length;
  }

  /** Export candidates to CSV (BR-04: candidate data export). */
  async exportCsv(
    tenantId: string,
    filters: CandidateListQueryDto,
  ): Promise<string> {
    const where: Prisma.CandidateWhereInput = { tenantId, deletedAt: null };

    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.source) {
      where.source = filters.source;
    }

    const term = filters.q ?? filters.search;
    if (term) {
      const s = term;
      where.OR = [
        { firstName: { contains: s, mode: 'insensitive' } },
        { lastName: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { currentCompany: { contains: s, mode: 'insensitive' } },
        { currentPosition: { contains: s, mode: 'insensitive' } },
      ];
    }

    const candidates = await this.prisma.candidate.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        source: true,
        currentCompany: true,
        currentPosition: true,
        status: true,
        talentPool: true,
        aiScore: true,
        createdAt: true,
      },
    });

    const headers = [
      'id',
      'first_name',
      'last_name',
      'email',
      'phone',
      'source',
      'current_company',
      'current_position',
      'status',
      'talent_pool',
      'ai_score',
      'created_at',
    ];

    const escapeCsv = (val: unknown): string => {
      if (val === null || val === undefined) return '';
      const s = String(val);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines = [headers.join(',')];
    for (const c of candidates) {
      lines.push([
        escapeCsv(c.id),
        escapeCsv(c.firstName),
        escapeCsv(c.lastName),
        escapeCsv(c.email),
        escapeCsv(c.phone),
        escapeCsv(c.source),
        escapeCsv(c.currentCompany),
        escapeCsv(c.currentPosition),
        escapeCsv(c.status),
        escapeCsv(c.talentPool),
        escapeCsv(c.aiScore),
        escapeCsv(c.createdAt),
      ].join(','));
    }

    return lines.join('\n');
  }

  /**
   * Set / refresh AI screening score and reason for a candidate.
   * Publishes a DATA_CHANGED audit event.
   */
  async updateAiScore(
    tenantId: string,
    candidateId: string,
    score: number,
    reason?: string,
    changedBy?: string,
  ) {
    if (score < 0 || score > 100) {
      throw new BadRequestException('aiScore must be between 0 and 100');
    }

    await this.findOne(tenantId, candidateId);

    const updated = await this.prisma.candidate.update({
      where: { id: candidateId },
      data: { aiScore: score, aiScoreReason: reason ?? null },
    });

    await this.eventBus?.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.candidate',
        entityId: candidateId,
        action: 'AI_SCORE_UPDATED',
        changedBy: changedBy || 'system',
        diff: { old: { aiScore: null }, new: { aiScore: score, aiScoreReason: reason } },
        tenantId,
      },
      { aggregateId: candidateId, tenantId, userId: changedBy || 'system' },
    );

    return updated;
  }

  /** Toggle talentPool flag on a candidate (add/remove from talent pool). */
  async toggleTalentPool(
    tenantId: string,
    candidateId: string,
    changedBy?: string,
  ) {
    const candidate = await this.findOne(tenantId, candidateId);
    const next = !(candidate as any).talentPool;

    const updated = await this.prisma.candidate.update({
      where: { id: candidateId },
      data: { talentPool: next },
    });

    await this.eventBus?.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.candidate',
        entityId: candidateId,
        action: next ? 'TALENT_POOL_ADDED' : 'TALENT_POOL_REMOVED',
        changedBy: changedBy || 'system',
        diff: {
          old: { talentPool: (candidate as any).talentPool },
          new: { talentPool: next },
        },
        tenantId,
      },
      { aggregateId: candidateId, tenantId, userId: changedBy || 'system' },
    );

    return updated;
  }

  /**
   * Store raw parsed CV text and mark parse timestamp.
   * The client is expected to send already-parsed text; this service persists it.
   */
  async parseCv(
    tenantId: string,
    candidateId: string,
    dto: ParseCvDto,
    changedBy?: string,
  ) {
    await this.findOne(tenantId, candidateId);

    const updated = await this.prisma.candidate.update({
      where: { id: candidateId },
      data: {
        cvRawText: dto.cvText,
        cvParsedAt: new Date(),
      },
    });

    await this.eventBus?.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.candidate',
        entityId: candidateId,
        action: 'CV_PARSED',
        changedBy: changedBy || 'system',
        diff: { old: { cvParsedAt: null }, new: { cvParsedAt: updated.cvParsedAt } },
        tenantId,
      },
      { aggregateId: candidateId, tenantId, userId: changedBy || 'system' },
    );

    return updated;
  }

  /** Bulk create candidates from parsed rows (partial-success per row). */
  async bulkCreate(tenantId: string, rows: Array<{ firstName: string; lastName: string; email: string; phone?: string; source?: string; currentCompany?: string; currentPosition?: string; notes?: string }>) {
    const results: { success: boolean; email?: string; error?: string }[] = [];
    for (const row of rows) {
      try {
        const existing = await this.prisma.candidate.findFirst({
          where: { tenantId, email: row.email },
        });
        if (existing && existing.deletedAt === null) {
          results.push({ success: false, email: row.email, error: 'already exists' });
          continue;
        }
        await this.prisma.candidate.create({
          data: {
            tenantId,
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            phone: row.phone ?? null,
            source: row.source ?? null,
            currentCompany: row.currentCompany ?? null,
            currentPosition: row.currentPosition ?? null,
            notes: row.notes ?? null,
          },
        });
        results.push({ success: true, email: row.email });
      } catch (err: any) {
        results.push({ success: false, email: row.email, error: err.message });
      }
    }
    return { total: rows.length, success: results.filter(r => r.success).length, failed: results.filter(r => !r.success).length, results };
  }
}
