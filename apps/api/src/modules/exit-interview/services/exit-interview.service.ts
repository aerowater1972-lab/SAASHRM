import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { ExitInterview, RequestStatus } from '@prisma/client';
import { CreateExitInterviewDto, CreateExitSurveyDto } from '../dto/create-exit-interview.dto';

@Injectable()
export class ExitInterviewService {
  constructor(private readonly prisma: PrismaService) {}

  async findByResignation(tenantId: string, resignationId: string) {
    const interview = await this.prisma.exitInterview.findUnique({
      where: { resignationId }
    });
    if (!interview) return null;
    return interview;
  }

  async create(tenantId: string, resignationId: string, dto: CreateExitInterviewDto) {
    const request = await this.prisma.resignationRequest.findFirst({
      where: { id: resignationId, tenantId },
      select: { id: true, status: true, exitInterview: true }
    });
    if (!request) throw new NotFoundException('Resignation request not found');
    if (request.status !== RequestStatus.APPROVED) {
      throw new BadRequestException('Exit interview can only be conducted for approved resignation');
    }
    if (request.exitInterview) {
      throw new BadRequestException('Exit interview already conducted for this resignation');
    }

    return this.prisma.exitInterview.create({
      data: {
        resignationId,
        reason: dto.reason,
        feedback: dto.feedback,
        wouldRecommend: dto.wouldRecommend,
        areasForImprovement: dto.areasForImprovement,
        conductedBy: dto.conductedBy,
        conductedAt: dto.conductedAt ? new Date(dto.conductedAt) : new Date(),
      }
    });
  }

  async createSurvey(tenantId: string, employeeId: string, dto: CreateExitSurveyDto) {
    // Find recent approved resignation for this employee
    const request = await this.prisma.resignationRequest.findFirst({
      where: { employeeId, tenantId, status: RequestStatus.APPROVED },
      orderBy: { effectiveDate: 'desc' },
      select: { id: true, status: true, exitInterview: true }
    });
    if (!request) {
      throw new NotFoundException('No approved resignation found for this employee');
    }
    if (request.exitInterview) {
      return this.updateSurvey(request.exitInterview.id, employeeId, dto);
    }

    return this.prisma.exitInterview.create({
      data: {
        resignationId: request.id,
        reason: dto.reason,
        feedback: dto.feedback,
        wouldRecommend: dto.wouldRecommend,
        areasForImprovement: dto.improvements,
        conductedBy: employeeId,
        conductedAt: new Date(),
      }
    });
  }

  async updateSurvey(exitInterviewId: string, employeeId: string, dto: CreateExitSurveyDto) {
    const existing = await this.prisma.exitInterview.findUnique({
      where: { id: exitInterviewId }
    });
    if (!existing) throw new NotFoundException('Exit survey not found');

    return this.prisma.exitInterview.update({
      where: { id: existing.id },
      data: {
        reason: dto.reason,
        feedback: dto.feedback,
        wouldRecommend: dto.wouldRecommend,
        areasForImprovement: dto.improvements,
      }
    });
  }

  async getStats(tenantId: string) {
    const tenantWhere = { resignation: { tenantId } };
    const total = await this.prisma.exitInterview.count({
      where: tenantWhere
    });
    const withFeedback = await this.prisma.exitInterview.count({
      where: { ...tenantWhere, feedback: { not: null } }
    });
    const withWouldRecommend = await this.prisma.exitInterview.count({
      where: { ...tenantWhere, wouldRecommend: true }
    });
    const avgWouldRecommend = total > 0 ? (withWouldRecommend / total) * 100 : 0;

    return {
      total,
      withFeedback,
      avgWouldRecommend: Math.round(avgWouldRecommend * 100) / 100,
      last30Days: await this.prisma.exitInterview.count({
        where: {
          ...tenantWhere,
          conductedAt: { gte: new Date(new Date().setDate(new Date().getDate() - 30)) },
        },
      })
    };
  }

  async getMonthlyTrend(tenantId: string, months: number = 6) {
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);

    const results = await this.prisma.$queryRaw`
      SELECT
        DATE_TRUNC('month', ei."conductedAt" AT TIME ZONE 'Asia/Jakarta') as month,
        COUNT(*) as count,
        AVG(CASE WHEN ei."wouldRecommend" THEN 1.0 ELSE 0.0 END) * 100 as recommend_rate,
        AVG(CASE WHEN ei.feedback IS NOT NULL AND LENGTH(ei.feedback) > 0 THEN 1.0 ELSE 0.0 END) * 100 as with_feedback_rate
      FROM public."ExitInterview" ei
      JOIN public."ResignationRequest" rr ON rr.id = ei."resignationId"
      WHERE rr."tenantId" = ${tenantId}
        AND ei."conductedAt" >= ${startDate}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return results as any[];
  }
}
