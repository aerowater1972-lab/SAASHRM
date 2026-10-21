import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { AuditService } from '@modules/admin/services/audit.service';
import { NotificationService } from '@modules/shared/notification/notification.service';
import {
  CreateFormDto,
  UpdateFormDto,
  SubmitFormResponseDto,
  DistributeFormDto,
  FormFilterDto,
} from './dto/forms.dto';
import { FormStatus, FormFieldType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';

interface TargetScope {
  departmentIds?: string[];
  gradeIds?: string[];
  employeeIds?: string[];
}

interface RespondentContext {
  employeeId?: string;
  userId?: string;
}

const CHOICE_TYPES: FormFieldType[] = [
  FormFieldType.SINGLE_CHOICE,
  FormFieldType.MULTIPLE_CHOICE,
  FormFieldType.DROPDOWN,
  FormFieldType.BOOLEAN,
];
const NUMERIC_TYPES: FormFieldType[] = [
  FormFieldType.RATING,
  FormFieldType.LIKERT_5,
  FormFieldType.NPS,
  FormFieldType.NUMBER,
];
const TEXT_TYPES: FormFieldType[] = [FormFieldType.TEXT, FormFieldType.TEXTAREA];

@Injectable()
export class FormsService {
  private readonly logger = new Logger(FormsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notification: NotificationService,
  ) {}

  // ——— Built-in templates (Talenta-style starter library) ———

  getTemplates() {
    return [
      {
        key: 'employee-satisfaction',
        name: 'Employee Satisfaction Survey',
        description: 'Survey kepuasan karyawan dasar dengan skala Likert dan komentar terbuka.',
        type: 'SURVEY',
        fields: [
          { label: 'Secara keseluruhan, seberapa puas Anda bekerja di perusahaan ini?', fieldType: FormFieldType.LIKERT_5, isRequired: true, order: 0 },
          { label: 'Saya memiliki kesempatan untuk belajar dan berkembang di sini', fieldType: FormFieldType.LIKERT_5, isRequired: true, order: 1 },
          { label: 'Atasan saya memberikan dukungan yang saya butuhkan', fieldType: FormFieldType.LIKERT_5, isRequired: true, order: 2 },
          { label: 'Saran perbaikan', fieldType: FormFieldType.TEXTAREA, isRequired: false, order: 3 },
        ],
      },
      {
        key: 'enps',
        name: 'eNPS Pulse',
        description: 'Satu pertanyaan eNPS untuk mengukur loyalitas karyawan.',
        type: 'SURVEY',
        fields: [
          { label: 'Seberapa besar kemungkinan Anda merekomendasikan perusahaan ini sebagai tempat kerja?', fieldType: FormFieldType.NPS, isRequired: true, order: 0 },
          { label: 'Alasan penilaian Anda', fieldType: FormFieldType.TEXTAREA, isRequired: false, order: 1 },
        ],
      },
      {
        key: 'yes-no-poll',
        name: 'Yes / No Poll',
        description: 'Polling cepat satu pertanyaan ya/tidak.',
        type: 'POLL',
        fields: [
          { label: 'Apakah Anda setuju?', fieldType: FormFieldType.BOOLEAN, isRequired: true, order: 0 },
          { label: 'Alasan (opsional)', fieldType: FormFieldType.TEXT, isRequired: false, order: 1 },
        ],
      },
      {
        key: 'onboarding-feedback',
        name: 'Onboarding Feedback',
        description: 'Umpan balik proses onboarding untuk karyawan baru.',
        type: 'FORM',
        fields: [
          { label: 'Bagaimana pengalaman onboarding Anda?', fieldType: FormFieldType.RATING, isRequired: true, order: 0 },
          { label: 'Apakah proses orientasi sudah jelas?', fieldType: FormFieldType.BOOLEAN, isRequired: true, order: 1 },
          { label: 'Yang paling membantu selama onboarding', fieldType: FormFieldType.TEXTAREA, isRequired: false, order: 2 },
          { label: 'Yang perlu diperbaiki', fieldType: FormFieldType.TEXTAREA, isRequired: false, order: 3 },
        ],
      },
      {
        key: 'general-feedback',
        name: 'General Feedback Form',
        description: 'Form umpan balik bebas dengan pertanyaan pilihan ganda dan komentar.',
        type: 'FORM',
        fields: [
          { label: 'Topik umpan balik', fieldType: FormFieldType.DROPDOWN, options: ['Tim', 'Proses kerja', 'Fasilitas', 'Lainnya'], isRequired: true, order: 0 },
          { label: 'Seberapa puas Anda dengan topik tersebut?', fieldType: FormFieldType.SINGLE_CHOICE, options: ['Sangat puas', 'Puas', 'Cukup', 'Kurang'], isRequired: true, order: 1 },
          { label: 'Detail umpan balik', fieldType: FormFieldType.TEXTAREA, isRequired: false, order: 2 },
        ],
      },
    ];
  }

  // ——— CRUD ———

  private fieldCreateInput(f: any, idx: number) {
    return {
      label: f.label,
      description: f.description ?? null,
      fieldType: f.fieldType,
      options: (f.options?.length ? f.options : Prisma.JsonNull) as Prisma.InputJsonValue,
      isRequired: f.isRequired ?? false,
      order: f.order ?? idx,
      placeholder: f.placeholder ?? null,
      validation: (f.validation ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      conditionalLogic: (f.conditionalLogic ?? Prisma.JsonNull) as Prisma.InputJsonValue,
    };
  }

  async create(tenantId: string, dto: CreateFormDto, actorId: string) {
    const form = await this.prisma.form.create({
      data: {
        tenantId,
        title: dto.title,
        description: dto.description ?? null,
        type: (dto.type ?? 'FORM') as any,
        status: FormStatus.DRAFT,
        isAnonymous: dto.isAnonymous ?? false,
        allowMultipleResponses: dto.allowMultipleResponses ?? true,
        targetScope: dto.targetScope ?? null,
        shareToken: randomUUID(),
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        thankYouMessage: dto.thankYouMessage ?? null,
        settings: (dto.settings ?? {}) as Prisma.InputJsonValue,
        createdBy: actorId,
        fields: {
          create: (dto.fields ?? []).map((f, idx) => this.fieldCreateInput(f, idx)),
        },
      },
      include: { fields: { orderBy: { order: 'asc' } } },
    });

    await this.audit.ingest({
      tenantId,
      module: 'forms',
      entity: 'form',
      entityId: form.id,
      action: 'CREATE',
      changedBy: actorId,
    });

    return form;
  }

  async findAll(tenantId: string, filters: FormFilterDto) {
    const { type, status, search, page = 1, limit = 20 } = filters;
    const where: Prisma.FormWhereInput = { tenantId, deletedAt: null };
    if (type) where.type = type as any;
    if (status) where.status = status as any;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.form.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          fields: { select: { id: true }, orderBy: { order: 'asc' } },
          _count: { select: { responses: true } },
        },
      }),
      this.prisma.form.count({ where }),
    ]);

    return {
      data: data.map((f) => ({ ...f, fieldCount: f.fields.length, fields: undefined })),
      meta: { total, page, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(tenantId: string, id: string) {
    const form = await this.prisma.form.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        fields: { orderBy: { order: 'asc' } },
        _count: { select: { responses: true } },
      },
    });
    if (!form) throw new NotFoundException('Form tidak ditemukan');
    return form;
  }

  async update(tenantId: string, id: string, dto: UpdateFormDto, actorId: string) {
    const form = await this.findOne(tenantId, id);

    const data: Prisma.FormUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.type !== undefined) data.type = dto.type as any;
    if (dto.isAnonymous !== undefined) data.isAnonymous = dto.isAnonymous;
    if (dto.allowMultipleResponses !== undefined) data.allowMultipleResponses = dto.allowMultipleResponses;
    if (dto.targetScope !== undefined) data.targetScope = dto.targetScope;
    if (dto.startDate !== undefined) data.startDate = dto.startDate ? new Date(dto.startDate) : null;
    if (dto.endDate !== undefined) data.endDate = dto.endDate ? new Date(dto.endDate) : null;
    if (dto.thankYouMessage !== undefined) data.thankYouMessage = dto.thankYouMessage;
    if (dto.settings !== undefined) data.settings = dto.settings as Prisma.InputJsonValue;
    if (dto.status !== undefined) data.status = dto.status as any;

    // Replace fields wholesale when provided (answers JSON keeps old field ids).
    if (dto.fields !== undefined) {
      await this.prisma.$transaction([
        this.prisma.formField.deleteMany({ where: { formId: form.id } }),
        this.prisma.form.update({
          where: { id: form.id },
          data: {
            ...data,
            fields: { create: dto.fields.map((f, idx) => this.fieldCreateInput(f, idx)) },
          },
        }),
      ]);
    } else {
      await this.prisma.form.update({ where: { id: form.id }, data });
    }

    await this.audit.ingest({
      tenantId,
      module: 'forms',
      entity: 'form',
      entityId: form.id,
      action: 'UPDATE',
      changedBy: actorId,
    });

    return this.findOne(tenantId, id);
  }

  async delete(tenantId: string, id: string, actorId: string) {
    const form = await this.findOne(tenantId, id);
    await this.prisma.form.update({
      where: { id: form.id },
      data: { deletedAt: new Date(), status: FormStatus.ARCHIVED },
    });
    await this.audit.ingest({
      tenantId,
      module: 'forms',
      entity: 'form',
      entityId: form.id,
      action: 'DELETE',
      changedBy: actorId,
    });
  }

  async publish(tenantId: string, id: string, actorId: string) {
    const form = await this.findOne(tenantId, id);
    if (form.fields.length === 0) {
      throw new BadRequestException('Cannot publish a form without fields');
    }
    const updated = await this.prisma.form.update({
      where: { id: form.id },
      data: { status: FormStatus.ACTIVE, shareToken: form.shareToken ?? randomUUID() },
      include: { fields: { orderBy: { order: 'asc' } } },
    });
    await this.audit.ingest({
      tenantId,
      module: 'forms',
      entity: 'form',
      entityId: form.id,
      action: 'UPDATE',
      changedBy: actorId,
    });
    return updated;
  }

  async close(tenantId: string, id: string, actorId: string) {
    const form = await this.findOne(tenantId, id);
    const updated = await this.prisma.form.update({
      where: { id: form.id },
      data: { status: FormStatus.CLOSED },
      include: { fields: { orderBy: { order: 'asc' } } },
    });
    await this.audit.ingest({
      tenantId,
      module: 'forms',
      entity: 'form',
      entityId: form.id,
      action: 'UPDATE',
      changedBy: actorId,
    });
    return updated;
  }

  async duplicate(tenantId: string, id: string, actorId: string) {
    const form = await this.findOne(tenantId, id);
    return this.create(
      tenantId,
      {
        title: `Salinan — ${form.title}`,
        description: form.description ?? undefined,
        type: form.type as any,
        isAnonymous: form.isAnonymous,
        allowMultipleResponses: form.allowMultipleResponses,
        targetScope: form.targetScope ?? undefined,
        thankYouMessage: form.thankYouMessage ?? undefined,
        settings: (form.settings as Record<string, any>) ?? undefined,
        fields: form.fields.map((f) => ({
          label: f.label,
          description: f.description ?? undefined,
          fieldType: f.fieldType,
          options: (f.options as string[] | null) ?? undefined,
          isRequired: f.isRequired,
          order: f.order,
          placeholder: f.placeholder ?? undefined,
          validation: (f.validation as Record<string, any> | null) ?? undefined,
          conditionalLogic: (f.conditionalLogic as Record<string, any> | null) ?? undefined,
        })),
      },
      actorId,
    );
  }

  // ——— Conditional logic & validation ———

  /** Evaluate a field's conditional logic against current answers (single-level rule). */
  isFieldVisible(field: { id: string; conditionalLogic: unknown }, answers: Record<string, any>): boolean {
    const logic = field.conditionalLogic as any;
    if (!logic || !logic.fieldId) return true;
    const actual = answers[logic.fieldId];
    const empty = actual === undefined || actual === null || actual === '' || (Array.isArray(actual) && actual.length === 0);

    switch (logic.operator) {
      case 'is_answered':
        return !empty;
      case 'not_equals':
        return empty ? true : String(actual) !== String(logic.value);
      case 'in':
        return !empty && Array.isArray(logic.value) ? logic.value.map(String).includes(String(actual)) : false;
      case 'not_in':
        return empty ? true : Array.isArray(logic.value) && !logic.value.map(String).includes(String(actual));
      case 'equals':
      default:
        return !empty && String(actual) === String(logic.value);
    }
  }

  private fieldOptions(field: { options: unknown }): string[] {
    const opts = field.options;
    return Array.isArray(opts) ? opts.map(String) : [];
  }

  private isMissing(value: any): boolean {
    return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
  }

  /** Validate answers against visible fields. Returns error messages (empty = valid). */
  validateAnswers(fields: any[], answers: Record<string, any>): string[] {
    const errors: string[] = [];
    for (const f of fields) {
      if (!this.isFieldVisible(f, answers)) continue;
      const v = answers[f.id];
      const missing = this.isMissing(v);

      if (f.isRequired && missing) {
        errors.push(`"${f.label}" wajib diisi.`);
        continue;
      }
      if (missing) continue;

      const validation = (f.validation ?? {}) as Record<string, any>;

      switch (f.fieldType) {
        case FormFieldType.NUMBER:
        case FormFieldType.NPS:
        case FormFieldType.RATING:
        case FormFieldType.LIKERT_5: {
          const n = Number(v);
          if (Number.isNaN(n)) {
            errors.push(`"${f.label}" harus berupa angka.`);
            break;
          }
          if (f.fieldType === FormFieldType.NPS && (n < 0 || n > 10)) {
            errors.push(`"${f.label}" harus antara 0 dan 10.`);
          } else if ((f.fieldType === FormFieldType.RATING || f.fieldType === FormFieldType.LIKERT_5) && (n < 1 || n > 5)) {
            errors.push(`"${f.label}" harus antara 1 dan 5.`);
          } else if (validation.min !== undefined && n < Number(validation.min)) {
            errors.push(`"${f.label}" minimal ${validation.min}.`);
          } else if (validation.max !== undefined && n > Number(validation.max)) {
            errors.push(`"${f.label}" maksimal ${validation.max}.`);
          }
          break;
        }
        case FormFieldType.SINGLE_CHOICE:
        case FormFieldType.DROPDOWN: {
          const opts = this.fieldOptions(f);
          if (opts.length > 0 && !opts.includes(String(v))) {
            errors.push(`"${f.label}" memiliki pilihan tidak valid.`);
          }
          break;
        }
        case FormFieldType.MULTIPLE_CHOICE: {
          if (!Array.isArray(v)) {
            errors.push(`"${f.label}" harus berupa daftar pilihan.`);
            break;
          }
          const opts = this.fieldOptions(f);
          if (opts.length > 0 && v.some((x: any) => !opts.includes(String(x)))) {
            errors.push(`"${f.label}" memiliki pilihan tidak valid.`);
          }
          break;
        }
        case FormFieldType.TEXT:
        case FormFieldType.TEXTAREA: {
          const s = String(v);
          if (validation.minLength !== undefined && s.length < Number(validation.minLength)) {
            errors.push(`"${f.label}" minimal ${validation.minLength} karakter.`);
          }
          if (validation.maxLength !== undefined && s.length > Number(validation.maxLength)) {
            errors.push(`"${f.label}" maksimal ${validation.maxLength} karakter.`);
          }
          break;
        }
        case FormFieldType.DATE: {
          if (Number.isNaN(Date.parse(String(v)))) {
            errors.push(`"${f.label}" harus berupa tanggal yang valid.`);
          }
          break;
        }
        default:
          break;
      }
    }
    return errors;
  }


  // ——— Response submission ———

  async submitResponse(tenantId: string, formId: string, dto: SubmitFormResponseDto, ctx: RespondentContext) {
    const form = await this.prisma.form.findFirst({
      where: { id: formId, tenantId, deletedAt: null },
      include: { fields: { orderBy: { order: 'asc' } } },
    });
    if (!form) throw new NotFoundException('Form not found');
    if (form.status !== FormStatus.ACTIVE) {
      throw new BadRequestException('Form tidak terbuka untuk pengisian');
    }
    const now = new Date();
    if (form.startDate && now < form.startDate) {
      throw new BadRequestException('Form belum dibuka');
    }
    if (form.endDate && now > form.endDate) {
      throw new BadRequestException('Form sudah melewati batas waktu');
    }

    const respondentId = form.isAnonymous
      ? (dto.respondentToken ?? null)
      : (ctx.employeeId ?? null);

    if (!form.allowMultipleResponses && respondentId) {
      const existing = await this.prisma.formResponse.findFirst({
        where: { formId: form.id, respondentId },
        select: { id: true },
      });
      if (existing) {
        throw new BadRequestException('Anda sudah mengirimkan respon untuk form ini');
      }
    }

    const errors = this.validateAnswers(form.fields, dto.answers);
    if (errors.length > 0) {
      throw new BadRequestException({ message: 'Jawaban belum valid', errors });
    }

    // Resolve display name for identified respondents (anonymity preserved for anonymous forms).
    let respondentName: string | null = null;
    if (!form.isAnonymous && ctx.employeeId) {
      const emp = await this.prisma.employee.findFirst({
        where: { id: ctx.employeeId, tenantId },
        select: { fullName: true },
      });
      respondentName = emp?.fullName ?? null;
    }

    const response = await this.prisma.formResponse.create({
      data: {
        tenantId,
        formId: form.id,
        respondentId,
        respondentName,
        answers: dto.answers as Prisma.InputJsonValue,
        durationMs: dto.durationMs ?? null,
      },
    });

    return {
      id: response.id,
      submittedAt: response.submittedAt,
      thankYouMessage: form.thankYouMessage ?? 'Terima kasih atas respon Anda.',
    };
  }


  // ——— Response listing / export / analytics ———

  async listResponses(tenantId: string, formId: string, page = 1, limit = 20) {
    const form = await this.findOne(tenantId, formId);
    const where: Prisma.FormResponseWhereInput = { formId: form.id };

    const [data, total] = await Promise.all([
      this.prisma.formResponse.findMany({
        where,
        orderBy: { submittedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.formResponse.count({ where }),
    ]);

    // Anonymity: never leak respondent identity for anonymous forms.
    const rows = data.map((r) => ({
      id: r.id,
      respondentId: form.isAnonymous ? null : r.respondentId,
      respondentName: form.isAnonymous ? null : r.respondentName,
      answers: r.answers,
      durationMs: r.durationMs,
      submittedAt: r.submittedAt,
    }));

    return {
      data: rows,
      meta: { total, page, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async exportCsv(tenantId: string, formId: string): Promise<string> {
    const form = await this.findOne(tenantId, formId);
    const responses = await this.prisma.formResponse.findMany({
      where: { formId: form.id },
      orderBy: { submittedAt: 'asc' },
    });

    const fields = form.fields;
    const header = ['Waktu Kirim', 'Responden', ...fields.map((f) => f.label)];
    const escape = (v: any): string => {
      const s = v === undefined || v === null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines: string[] = [header.map(escape).join(',')];
    for (const r of responses) {
      const answers = (r.answers ?? {}) as Record<string, any>;
      lines.push(
        [
          escape(new Date(r.submittedAt).toISOString()),
          escape(form.isAnonymous ? 'Anonim' : r.respondentName ?? r.respondentId ?? 'Karyawan'),
          ...fields.map((f) => escape(answers[f.id])),
        ].join(','),
      );
    }
    return lines.join('\r\n');
  }

  async analytics(tenantId: string, formId: string) {
    const form = await this.findOne(tenantId, formId);
    const responses = await this.prisma.formResponse.findMany({
      where: { formId: form.id },
      select: { answers: true, respondentId: true, submittedAt: true },
    });

    const fields = [...form.fields].sort((a, b) => a.order - b.order);

    const fieldStats = fields.map((f) => {
      const values: any[] = [];
      let answeredResponses = 0;
      for (const r of responses) {
        const ans = (r.answers as Record<string, any>) ?? {};
        const v = ans[f.id];
        const missing = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
        if (missing) continue;
        answeredResponses++;
        if (Array.isArray(v)) values.push(...v.map(String));
        else values.push(v);
      }

      const stat: any = {
        id: f.id,
        label: f.label,
        fieldType: f.fieldType,
        isRequired: f.isRequired,
        order: f.order,
        answered: answeredResponses,
        skipped: responses.length - answeredResponses,
      };

      if (CHOICE_TYPES.includes(f.fieldType)) {
        const options =
          f.fieldType === FormFieldType.BOOLEAN
            ? ['true', 'false']
            : this.fieldOptions(f);
        const counts = new Map<string, number>(options.map((o) => [o, 0]));
        for (const v of values) {
          const k = String(v);
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        stat.distribution = [...counts.entries()].map(([value, count]) => ({
          value,
          count,
          percentage: values.length ? Math.round((count / values.length) * 1000) / 10 : 0,
        }));
      }

      if (NUMERIC_TYPES.includes(f.fieldType)) {
        const nums = values.map(Number).filter((n) => !Number.isNaN(n));
        if (nums.length > 0) {
          stat.average = Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
          stat.min = Math.min(...nums);
          stat.max = Math.max(...nums);
        }
      }

      if (TEXT_TYPES.includes(f.fieldType)) {
        stat.samples = values.slice(-10).map(String);
      }

      return stat;
    });

    // Completion rate: average share of required visible fields answered per response.
    let completionSum = 0;
    for (const r of responses) {
      const ans = (r.answers as Record<string, any>) ?? {};
      const requiredVisible = fields.filter((f) => f.isRequired && this.isFieldVisible(f, ans));
      if (requiredVisible.length === 0) {
        completionSum += 100;
        continue;
      }
      const answeredCount = requiredVisible.filter((f) => !this.isMissing(ans[f.id])).length;
      completionSum += (answeredCount / requiredVisible.length) * 100;
    }

    const respondentIds = new Set(responses.map((r) => r.respondentId).filter(Boolean));

    return {
      form: {
        id: form.id,
        title: form.title,
        type: form.type,
        status: form.status,
        isAnonymous: form.isAnonymous,
        startDate: form.startDate,
        endDate: form.endDate,
        createdAt: form.createdAt,
      },
      totalResponses: responses.length,
      uniqueRespondents: respondentIds.size,
      completionRate:
        responses.length > 0 ? Math.round((completionSum / responses.length) * 10) / 10 : 0,
      firstResponseAt: responses.length
        ? responses.reduce((min, r) => (r.submittedAt < min ? r.submittedAt : min), responses[0].submittedAt)
        : null,
      lastResponseAt: responses.length
        ? responses.reduce((max, r) => (r.submittedAt > max ? r.submittedAt : max), responses[0].submittedAt)
        : null,
      fields: fieldStats,
    };
  }


  // ——— Distribution ———

  private async resolveTargetEmployees(tenantId: string, targetScope?: string | null): Promise<string[]> {
    if (!targetScope) {
      const employees = await this.prisma.employee.findMany({
        where: { tenantId, status: 'ACTIVE', deletedAt: null },
        select: { id: true },
      });
      return employees.map((e) => e.id);
    }

    let parsed: TargetScope = {};
    try {
      parsed = JSON.parse(targetScope);
    } catch {
      return [];
    }

    const employees = await this.prisma.employee.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        deletedAt: null,
        ...(parsed.employeeIds?.length ? { id: { in: parsed.employeeIds } } : {}),
        employments: {
          some: {
            isActive: true,
            departmentId: parsed.departmentIds?.length ? { in: parsed.departmentIds } : undefined,
            gradeId: parsed.gradeIds?.length ? { in: parsed.gradeIds } : undefined,
          },
        },
      },
      select: { id: true },
    });
    return employees.map((e) => e.id);
  }

  /** Push the form to every targeted employee as an in-app / ESS notification. */
  async distribute(tenantId: string, formId: string, dto: DistributeFormDto, actorId: string) {
    const form = await this.findOne(tenantId, formId);
    const targetIds = await this.resolveTargetEmployees(tenantId, form.targetScope);

    let sent = 0;
    for (const employeeId of targetIds) {
      await this.notification
        .send({
          tenantId,
          employeeId,
          templateKey: 'form.distributed',
          title: `Formulir: ${form.title}`,
          body: dto.message?.trim() || `Anda diminta mengisi "${form.title}". Silakan isi sekarang.`,
          link: `/forms/${form.id}/fill`,
          payload: { formId: form.id },
        })
        .catch((err) => this.logger.warn(`Distribute form to ${employeeId} failed: ${err.message}`));
      sent++;
    }

    await this.audit.ingest({
      tenantId,
      module: 'forms',
      entity: 'form',
      entityId: form.id,
      action: 'UPDATE',
      changedBy: actorId,
    });

    return { targeted: targetIds.length, sent, link: `/forms/${form.id}/fill` };
  }
}

