import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { SharedModule } from './modules/shared/shared.module';
import { AuthGuard } from './common/guards/auth.guard';
import { TenantAccessGuard } from './common/guards/tenant-access.guard';
import { CsrfGuard } from './common/guards/csrf.guard';
import { PermissionGuard } from './common/guards/permission.guard';
import { PlatformAuditInterceptor } from './common/interceptors/platform-audit.interceptor';
import { WorkflowModule } from './modules/shared/workflow/workflow.module';
import { HealthModule } from './modules/shared/health/health.module';
import { AdminModule } from './modules/admin/admin.module';
import { EmployeeModule } from './modules/employee/employee.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { RecruitmentModule } from './modules/recruitment/recruitment.module';
import { EssModule } from './modules/ess/ess.module';
import { PerformanceModule } from './modules/performance/performance.module';
import { ExpenseModule } from './modules/expense/expense.module';
import { AssetModule } from './modules/asset/asset.module';
import { BenefitModule } from './modules/benefit/benefit.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AIAnalyticsModule } from './modules/ai/ai.module';
import { ResignationModule } from './modules/resignation/resignation.module';
import { LearningModule } from './modules/learning/learning.module';
import { EmployeeRelationsModule } from './modules/employee-relations/employee-relations.module';
import { HelpdeskModule } from './modules/helpdesk/helpdesk.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { EbupotModule } from './modules/ebupot/ebupot.module';
import { EngagementSurveyModule } from './modules/engagement-survey/engagement-survey.module';
import { ManpowerPlanningModule } from './modules/manpower-planning/manpower-planning.module';
import { BillingModule } from './modules/billing/billing.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { Feedback360Module } from './modules/feedback360/feedback360.module';
import { FormsModule } from './modules/forms/forms.module';
import { BiometricsModule } from './modules/biometrics/biometrics.module';
import { IDPModule } from './modules/idp/idp.module';
import { LmsModule } from './modules/lms/lms.module';
import { ProvincialWageModule } from './modules/provincial-wage/provincial-wage.module';
import { DocumentManagementModule } from './modules/document-management/document-management.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { CommunicationsModule } from './modules/communications/communications.module';
import { CompensationModule } from './modules/compensation/compensation.module';
import { SuccessionPlanningModule } from './modules/succession-planning/succession-planning.module';
import { OutsourcingModule } from './modules/outsourcing/outsourcing.module';
import { PdpaModule } from './modules/pdpa/pdpa.module';
import { UnionRegistryModule } from './modules/union-registry/union-registry.module';
import { ApiKeyModule } from './modules/api-key/api-key.module';
import { SandboxModule } from './modules/sandbox/sandbox.module';
import { DeprecationInterceptor } from './common/interceptors/deprecation.interceptor';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { AuthModule } from './modules/auth/auth.module';
import { LeadsModule } from './modules/leads/leads.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: config.get<number>('THROTTLE_TTL', 60000),
            limit: config.get<number>('THROTTLE_LIMIT', 100),
          },
        ],
        // Key auth attempts per account+IP: one office NAT can no longer
        // lock out every user, and one IP cannot brute-force many accounts.
        getTracker: (req: Record<string, any>) => {
          const ip: string =
            req.ip ?? req.socket?.remoteAddress ?? 'unknown';
          const url: string = req.originalUrl ?? req.url ?? '';
          const email = req.body?.email;
          if (
            typeof email === 'string' &&
            email.length > 0 &&
            url.includes('/admin/auth/')
          ) {
            return `${ip}:${email.toLowerCase()}`;
          }
          return ip;
        },
      }),
    }),
    PrismaModule,
    SharedModule,
    WorkflowModule,
    HealthModule,
    AdminModule,
    BillingModule,
    EmployeeModule,
    AttendanceModule,
    PayrollModule,
    RecruitmentModule,
    EssModule,
    PerformanceModule,
    ExpenseModule,
    AssetModule,
    BenefitModule,
    AnalyticsModule,
    AIAnalyticsModule,
    ResignationModule,
    LearningModule,
    EmployeeRelationsModule,
    EngagementSurveyModule,
    Feedback360Module,
    FormsModule,
    IDPModule,
    LmsModule,
    ManpowerPlanningModule,
    ProvincialWageModule,
    DocumentManagementModule,
    IntegrationsModule,
    CommunicationsModule,
    CompensationModule,
    HelpdeskModule,
    EbupotModule,
    TasksModule,
    ApiKeyModule,
    SandboxModule,
    SuccessionPlanningModule,
    OutsourcingModule,
    PdpaModule,
    UnionRegistryModule,
    BiometricsModule,
    WebhooksModule,
    AuthModule,
    LeadsModule,
    OnboardingModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: TenantAccessGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: PlatformAuditInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: DeprecationInterceptor,
    },
  ],
})
export class AppModule {}