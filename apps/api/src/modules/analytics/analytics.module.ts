import { Module } from '@nestjs/common';
import { AnalyticsController } from './controllers/analytics.controller';
import { AnalyticsService } from './services/analytics.service';
import { WorkforceInsightsService } from './services/workforce-insights.service';
import { AttritionPredictionService } from './services/attrition-prediction.service';
import { AttritionPredictionController } from './controllers/attrition-prediction.controller';
import { ScheduledReportService } from './services/scheduled-report.service';
import { ScheduledReportController } from './controllers/scheduled-report.controller';
import { ScheduledReportCron } from './scheduled-report.cron';
import { CustomDashboardController } from './controllers/custom-dashboard.controller';
import { CustomDashboardService } from './services/custom-dashboard.service';
import { IntegrationsModule } from '@modules/integrations/integrations.module';

@Module({
  imports: [IntegrationsModule],
  controllers: [
    AnalyticsController,
    AttritionPredictionController,
    ScheduledReportController,
    CustomDashboardController,
  ],
  providers: [
    AnalyticsService,
    WorkforceInsightsService,
    AttritionPredictionService,
    ScheduledReportService,
    ScheduledReportCron,
    CustomDashboardService,
  ],
  exports: [
    AnalyticsService,
    WorkforceInsightsService,
    AttritionPredictionService,
    ScheduledReportService,
    CustomDashboardService,
  ],
})
export class AnalyticsModule {}

