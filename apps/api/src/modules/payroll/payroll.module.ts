import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { EmployeeModule } from '@modules/employee/employee.module';
import { ComponentController } from './controllers/component.controller';
import { PeriodController } from './controllers/period.controller';
import { RunController } from './controllers/run.controller';
import { PayslipController } from './controllers/payslip.controller';
import { BpjsController } from './controllers/bpjs.controller';
import { TaxController } from './controllers/tax.controller';
import { SalaryComponentController } from './controllers/salary-component.controller';
import { BankTransferController } from './controllers/bank-transfer.controller';
import { PayrollAdjustmentController } from './controllers/payroll-adjustment.controller';
import { ThrController } from './controllers/thr.controller';
import { SeveranceController } from './controllers/severance.controller';
import { FlipController } from './controllers/flip.controller';
import { PayrollReportController } from './controllers/payroll-report.controller';
import { ComponentService } from './services/component.service';
import { PeriodService } from './services/period.service';
import { RunService } from './services/run.service';
import { PayslipService } from './services/payslip.service';
import { BpjsService } from './services/bpjs.service';
import { TaxService } from './services/tax.service';
import { PayrollAdjustmentService } from './services/payroll-adjustment.service';
import { ThrService } from './services/thr.service';
import { SeveranceService } from './services/severance.service';
import { BankTransferFormatterService } from './services/bank-transfer-formatter.service';
import { PayrollEventConsumer } from './services/payroll-event.consumer';
import { RegulatorySyncService } from './services/regulatory-sync.service';
import { FlipService } from './services/flip.service';
import { FlipDisbursementCron } from './services/flip-disbursement.cron';
import { PayrollReportService } from './services/payroll-report.service';
import { PdfPayslipService } from './services/pdf-payslip.service';
import { IntegrationsModule } from '@modules/integrations/integrations.module';

@Module({
  imports: [EmployeeModule, IntegrationsModule],
  controllers: [
    ComponentController,
    PeriodController,
    RunController,
    PayslipController,
    BpjsController,
    TaxController,
    SalaryComponentController,
    BankTransferController,
    PayrollAdjustmentController,
    ThrController,
    SeveranceController,
    FlipController,
    PayrollReportController,
  ],
  providers: [
    ComponentService,
    PeriodService,
    RunService,
    PayslipService,
    BpjsService,
    TaxService,
    PayrollAdjustmentService,
    ThrService,
    SeveranceService,
    RegulatorySyncService,
    PayrollEventConsumer,
    BankTransferFormatterService,
    FlipService,
    FlipDisbursementCron,
    PayrollReportService,
    PdfPayslipService,
  ],
  exports: [
    ComponentService,
    PeriodService,
    RunService,
    PayslipService,
    BpjsService,
    TaxService,
    PayrollAdjustmentService,
    ThrService,
    SeveranceService,
    RegulatorySyncService,
    PdfPayslipService,
  ],
})
export class PayrollModule implements OnModuleInit {
  private readonly logger = new Logger(PayrollModule.name);
  private reminderTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly thrService: ThrService) {}

  onModuleInit() {
    // THR reminder: H-14 before holiday (Permenaker 6/2016).
    // Checked daily; tenant can configure via settings.thrReminderDays.
    this.reminderTimer = setInterval(() => {
      this.thrService
        .runThrReminderCheck()
        .then((sent) => {
          if (sent > 0) this.logger.log(`THR reminder sent to ${sent} HR user(s)`);
        })
        .catch((err) => this.logger.warn(`THR reminder check failed: ${err.message}`));
    }, 24 * 60 * 60 * 1000);

    this.logger.log('THR reminder scheduler started (interval: 24h)');
  }

  onModuleDestroy() {
    if (this.reminderTimer) clearInterval(this.reminderTimer);
  }
}
