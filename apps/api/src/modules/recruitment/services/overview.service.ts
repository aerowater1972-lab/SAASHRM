import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { Prisma } from '@prisma/client';

export interface OverviewFilters {
  jobPostingId?: string;
}

export interface TimeToHireFilters {
  jobPostingId?: string;
  startDate?: string;
  endDate?: string;
}

export interface ActivityLogFilters {
  entity?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Recruitment Overview/Home, Calendar, Activity log & Reports (Time to Hire)
 * — menutup gap menu New Talenta Recruitment nomor 1 (Overview/Home),
 * 4 (Calendar), 5 (Activity log) dan 6 (Reports).
 */
@Injectable()
export class OverviewService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ringkasan ala Talenta Home:
   * - Upcoming interviews: jadwal interview terdekat (status SCHEDULED).
   * - Candidates overview: New candidates, Unscheduled interview,
   *   Unresponsive offering (offer SENT tanpa respons > 3 hari).
   * - Job openings overview: Closing date (<=7 hari), In draft,
   *   Low performance (published tanpa pelamar).
   */
  async getOverview(tenantId: string, filters: OverviewFilters = {}) {
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * DAY_MS);
    const threeDaysAgo = new Date(now.getTime() - 3 * DAY_MS);

    const postingFilter = filters.jobPostingId
      ? { jobPostingId: filters.jobPostingId }
      : {};

    const [
      upcomingInterviews,
      newCandidates,
      unscheduledInterview,
      unresponsiveOffering,
      closingSoon,
      inDraft,
      lowPerformance,
    ] = await Promise.all([
      this.prisma.interview.findMany({
        where: {
          status: 'SCHEDULED' as any,
          scheduledAt: { gte: now, lte: in7Days },
          application: { tenantId, ...postingFilter },
        },
        select: {
          id: true,
          stage: true,
          type: true,
          scheduledAt: true,
          durationMinutes: true,
          location: true,
          meetingLink: true,
          interviewerId: true,
          application: {
            select: {
              id: true,
              candidate: {
                select: { id: true, firstName: true, lastName: true, email: true },
              },
              jobPosting: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 10,
      }),
      this.prisma.application.count({
        where: { tenantId, status: 'NEW' as any, ...postingFilter },
      }),
      this.prisma.application.count({
        where: {
          tenantId,
          status: 'INTERVIEW' as any,
          ...postingFilter,
          interviews: { none: {} },
        },
      }),
      this.prisma.offer.findMany({
        where: {
          status: 'SENT' as any,
          sentAt: { not: null, lte: threeDaysAgo },
          application: { tenantId, ...postingFilter },
        },
        select: {
          id: true,
          sentAt: true,
          joinDate: true,
          application: {
            select: {
              id: true,
              candidate: {
                select: { id: true, firstName: true, lastName: true, email: true },
              },
              jobPosting: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { sentAt: 'asc' },
        take: 10,
      }),
      this.prisma.jobPosting.findMany({
        where: {
          tenantId,
          status: 'PUBLISHED' as any,
          closingDate: { gte: now, lte: in7Days },
          ...(filters.jobPostingId ? { id: filters.jobPostingId } : {}),
        },
        select: { id: true, title: true, closingDate: true, location: true },
        orderBy: { closingDate: 'asc' },
        take: 10,
      }),
      this.prisma.jobPosting.count({
        where: {
          tenantId,
          status: 'DRAFT' as any,
          ...(filters.jobPostingId ? { id: filters.jobPostingId } : {}),
        },
      }),
      this.prisma.jobPosting.findMany({
        where: {
          tenantId,
          status: 'PUBLISHED' as any,
          applications: { none: {} },
          ...(filters.jobPostingId ? { id: filters.jobPostingId } : {}),
        },
        select: { id: true, title: true, postedAt: true, location: true },
        orderBy: { postedAt: 'desc' },
        take: 10,
      }),
    ]);

    return {
      upcomingInterviews,
      candidatesOverview: {
        newCandidates,
        unscheduledInterview,
        unresponsiveOfferingCount: unresponsiveOffering.length,
        unresponsiveOffering,
      },
      jobOpeningsOverview: {
        closingSoonCount: closingSoon.length,
        closingSoon,
        inDraft,
        lowPerformanceCount: lowPerformance.length,
        lowPerformance,
      },
    };
  }

  /**
   * Kalender interview (Talenta menu Calendar): daftar interview lintas
   * lowongan pada rentang tanggal tertentu, beserta kandidat & lowongannya.
   */
  async getInterviewCalendar(
    tenantId: string,
    filters: { from?: string; to?: string; status?: string } = {},
  ) {
    const from = filters.from ? new Date(filters.from) : new Date();
    const to = filters.to
      ? new Date(filters.to)
      : new Date(from.getTime() + 30 * DAY_MS);

    const where: Prisma.InterviewWhereInput = {
      scheduledAt: { gte: from, lte: to },
      application: { tenantId },
    };
    if (filters.status) where.status = filters.status as any;

    return this.prisma.interview.findMany({
      where,
      select: {
        id: true,
        stage: true,
        type: true,
        scheduledAt: true,
        durationMinutes: true,
        location: true,
        meetingLink: true,
        status: true,
        interviewerId: true,
        score: true,
        application: {
          select: {
            id: true,
            status: true,
            candidate: {
              select: { id: true, firstName: true, lastName: true, email: true, phone: true },
            },
            jobPosting: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  /**
   * Laporan Time to Hire (Talenta menu Reports): hari dari pelamar masuk
   * (appliedAt) sampai kandidat diterima (acceptance offer terakhir, atau
   * update terakhir aplikasi berstatus ACCEPTED), digabung per lowongan.
   */
  async getTimeToHire(tenantId: string, filters: TimeToHireFilters = {}) {
    const where: Prisma.ApplicationWhereInput = {
      tenantId,
      status: 'ACCEPTED' as any,
    };
    if (filters.jobPostingId) where.jobPostingId = filters.jobPostingId;
    if (filters.startDate || filters.endDate) {
      where.appliedAt = {};
      if (filters.startDate) where.appliedAt.gte = new Date(filters.startDate);
      if (filters.endDate) where.appliedAt.lte = new Date(filters.endDate);
    }

    const apps = await this.prisma.application.findMany({
      where,
      select: {
        id: true,
        appliedAt: true,
        updatedAt: true,
        jobPosting: { select: { id: true, title: true } },
        candidate: { select: { id: true, firstName: true, lastName: true } },
        offers: {
          where: { status: 'ACCEPTED' as any },
          select: { acceptedAt: true },
          orderBy: { acceptedAt: 'asc' },
          take: 1,
        },
      },
      orderBy: { appliedAt: 'desc' },
      take: 500,
    });

    const rows = apps.map((a) => {
      const acceptedAt = a.offers?.[0]?.acceptedAt ?? a.updatedAt;
      const days = Math.max(
        0,
        Math.round((acceptedAt.getTime() - a.appliedAt.getTime()) / DAY_MS),
      );
      return {
        applicationId: a.id,
        candidate: a.candidate
          ? `${a.candidate.firstName} ${a.candidate.lastName}`
          : '',
        jobPostingId: a.jobPosting?.id,
        jobTitle: a.jobPosting?.title ?? '',
        appliedAt: a.appliedAt,
        acceptedAt,
        timeToHireDays: days,
      };
    });

    const byJob = new Map<
      string,
      {
        jobPostingId: string;
        jobTitle: string;
        hires: number;
        totalDays: number;
        minDays: number;
        maxDays: number;
      }
    >();
    for (const r of rows) {
      const key = r.jobPostingId ?? '-';
      const cur = byJob.get(key) ?? {
        jobPostingId: key,
        jobTitle: r.jobTitle,
        hires: 0,
        totalDays: 0,
        minDays: Number.POSITIVE_INFINITY,
        maxDays: 0,
      };
      cur.hires += 1;
      cur.totalDays += r.timeToHireDays;
      cur.minDays = Math.min(cur.minDays, r.timeToHireDays);
      cur.maxDays = Math.max(cur.maxDays, r.timeToHireDays);
      byJob.set(key, cur);
    }

    const perJob = [...byJob.values()].map((j) => ({
      ...j,
      avgDays: j.hires ? Math.round((j.totalDays / j.hires) * 10) / 10 : 0,
      minDays: j.hires ? j.minDays : 0,
    }));

    const totalDays = rows.reduce((acc, r) => acc + r.timeToHireDays, 0);

    return {
      overall: {
        hires: rows.length,
        avgDays: rows.length ? Math.round((totalDays / rows.length) * 10) / 10 : 0,
        minDays: rows.length ? Math.min(...rows.map((r) => r.timeToHireDays)) : 0,
        maxDays: rows.length ? Math.max(...rows.map((r) => r.timeToHireDays)) : 0,
      },
      perJob,
      rows: rows.slice(0, 200),
    };
  }

  /**
   * Activity log rekrutmen (Talenta menu Activity log): membaca jejak audit
   * modul recruitment (ditulis lewat event DATA_CHANGED pada mutasi
   * kandidat/lamaran/offer/lowongan/requisition), filterable per entity,
   * action, dan rentang waktu.
   */
  async getActivityLog(tenantId: string, filters: ActivityLogFilters = {}) {
    const where: Prisma.AuditLogWhereInput = {
      tenantId,
      module: 'recruitment',
    };
    if (filters.entity) where.entity = filters.entity;
    if (filters.action) where.action = filters.action;
    if (filters.startDate || filters.endDate) {
      where.changedAt = {};
      if (filters.startDate) where.changedAt.gte = new Date(filters.startDate);
      if (filters.endDate) where.changedAt.lte = new Date(filters.endDate);
    }

    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = Math.min(filters.limit && filters.limit > 0 ? filters.limit : 20, 100);
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { id: true, fullName: true, email: true } } },
        orderBy: { changedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { data, total, page, pageSize: limit };
  }
}
