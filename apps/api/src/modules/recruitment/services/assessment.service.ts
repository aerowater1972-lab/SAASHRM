import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { DomainEventType } from '@modules/shared/events/event-registry';
import { CreateAssessmentDto, SubmitAssessmentDto } from '../dto/assessment.dto';

@Injectable()
export class AssessmentService {
  constructor(private readonly prisma: PrismaService, private readonly eventBus: EventBusService) {}

  async create(tenantId: string, dto: CreateAssessmentDto, changedBy?: string) {
    const posting = await (this.prisma as any).jobPosting.findFirst({ where: { id: dto.jobPostingId, tenantId }, select: { id: true } });
    if (!posting) throw new NotFoundException('Job posting not found');
    const created = await (this.prisma as any).jobAssessment.create({
      data: {
        tenantId, jobPostingId: dto.jobPostingId, title: dto.title, description: dto.description,
        durationMins: dto.durationMins, passingScore: dto.passingScore,
        questions: dto.questions?.length ? { create: dto.questions.map((q, i) => ({
          questionText: q.questionText, questionType: q.questionType ?? 'MULTIPLE_CHOICE',
          options: q.options ?? [], correctAnswer: q.correctAnswer, maxScore: q.maxScore ?? 10,
          weight: q.weight ?? 1, order: i, competency: q.competency })) } : undefined,
      },
      include: { questions: { orderBy: { order: 'asc' } } },
    });
    await this.audit(tenantId, created.id, 'CREATE', changedBy);
    return created;
  }

  list(tenantId: string, jobPostingId?: string) {
    return (this.prisma as any).jobAssessment.findMany({
      where: { tenantId, ...(jobPostingId ? { jobPostingId } : {}) },
      include: { questions: { orderBy: { order: 'asc' } }, _count: { select: { results: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(tenantId: string, id: string) {
    const a = await (this.prisma as any).jobAssessment.findFirst({
      where: { id, tenantId },
      include: { questions: { orderBy: { order: 'asc' } }, results: { include: { application: { include: { candidate: { select: { id: true, firstName: true, lastName: true, email: true } } } } } } },
    });
    if (!a) throw new NotFoundException('Assessment not found');
    return a;
  }

  /** Talenta: assessment invitations — kirim undangan ke satu lamaran. */
  async invite(tenantId: string, applicationId: string, assessmentId: string, changedBy?: string) {
    const app = await (this.prisma as any).application.findFirst({ where: { id: applicationId, tenantId }, select: { id: true } });
    if (!app) throw new NotFoundException('Application not found');
    const tmpl = await (this.prisma as any).jobAssessment.findFirst({ where: { id: assessmentId, tenantId }, include: { questions: true } });
    if (!tmpl) throw new NotFoundException('Assessment template not found');
    const maxScore = tmpl.questions.reduce((s: number, q: any) => s + Number(q.maxScore ?? 10) * Number(q.weight ?? 1), 0);
    const existing = await (this.prisma as any).candidateAssessment.findUnique({ where: { applicationId_assessmentId: { applicationId, assessmentId } } }).catch(() => null);
    if (existing) throw new BadRequestException('Assessment already invited for this application');
    const created = await (this.prisma as any).candidateAssessment.create({
      data: { tenantId, applicationId, assessmentId, status: 'INVITED', maxScore },
    });
    await this.audit(tenantId, created.id, 'INVITE', changedBy, { applicationId, assessmentId });
    return created;
  }

  /** Talenta: real-time results — submit jawaban, auto-score MCQ & rating, essay perlu review manual. */
  async submit(tenantId: string, resultId: string, dto: SubmitAssessmentDto, changedBy?: string) {
    const result = await (this.prisma as any).candidateAssessment.findFirst({
      where: { id: resultId, tenantId },
      include: { assessment: { include: { questions: true } } },
    });
    if (!result) throw new NotFoundException('Assessment result not found');
    if (result.status === 'COMPLETED') throw new BadRequestException('Assessment already completed');
    const qmap = new Map((result.assessment?.questions ?? []).map((q: any) => [q.id, q]));
    let total = 0;
    const answers = (dto.answers ?? []).map((a) => {
      const q: any = qmap.get(a.questionId);
      let score = 0;
      if (q) {
        if ((q.questionType ?? 'MULTIPLE_CHOICE') === 'MULTIPLE_CHOICE' && q.correctAnswer) {
          score = String(a.answer).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()
            ? Number(q.maxScore ?? 10) * Number(q.weight ?? 1) : 0;
        } else if (q.questionType === 'RATING_SCALE') {
          const v = Math.max(1, Math.min(5, Number(a.answer) || 0));
          score = (v / 5) * Number(q.maxScore ?? 10) * Number(q.weight ?? 1);
        }
      }
      total += score;
      return { questionId: a.questionId, answer: a.answer, score: Math.round(score * 100) / 100 };
    });
    const updated = await (this.prisma as any).candidateAssessment.update({
      where: { id: resultId },
      data: { status: 'COMPLETED', totalScore: Math.round(total * 100) / 100, completedAt: new Date(), answers },
    });
    await this.audit(tenantId, resultId, 'SUBMIT', changedBy, { totalScore: updated.totalScore });
    return updated;
  }

  /** List assessment results for a given application. */
  async byApplication(tenantId: string, applicationId: string) {
    return this.prisma.candidateAssessment.findMany({
      where: { tenantId, applicationId },
      include: { assessment: { include: { questions: { orderBy: { order: 'asc' } } } } },
      orderBy: { completedAt: 'desc' },
    });
  }

  private audit(tenantId: string, entityId: string, action: string, changedBy?: string, extra?: any) {
    this.eventBus.publishTyped(
      DomainEventType.DATA_CHANGED,
      {
        module: 'recruitment',
        entity: 'recruitment.assessment',
        entityId,
        action: `ASSESSMENT_${action}`,
        changedBy: changedBy || 'system',
        diff: extra || {},
        tenantId,
      },
      { aggregateId: entityId, tenantId, userId: changedBy || 'system' },
    );
  }
}
