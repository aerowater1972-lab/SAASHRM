import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { EmployeeModule } from '@modules/employee/employee.module';
import { IntegrationsModule } from '@modules/integrations/integrations.module';
import { AttendanceController } from './controllers/attendance.controller';
import { ShiftController } from './controllers/shift.controller';
import { OvertimeController } from './controllers/overtime.controller';
import { OvertimeApiController, OvertimeRecordsApiController } from './controllers/overtime-api.controller';
import { LeaveController } from './controllers/leave.controller';
import { BiometricController } from './controllers/biometric.controller';
import { LiveTrackingController } from './controllers/live-tracking.controller';
import { ShiftRotationController } from './controllers/shift-rotation.controller';
import { AttendanceService } from './services/attendance.service';
import { ShiftService } from './services/shift.service';
import { OvertimeService } from './services/overtime.service';
import { LeaveService } from './services/leave.service';
import { BiometricService } from './services/biometric.service';
import { LivenessService } from './services/liveness.service';
import { FacePipelineService } from './services/face-pipeline.service';
import { FACE_PROVIDER_TOKEN, createFaceProvider } from './services/face/face-provider.factory';
import { LiveTrackingService } from './services/live-tracking.service';
import { ShiftRotationService } from './services/shift-rotation.service';
import { QrTokenService } from './services/qr-token.service';
import { AuditService } from '@modules/admin/services/audit.service';
import { PayrollAdjustmentService } from '@modules/payroll/services/payroll-adjustment.service';

@Module({
  imports: [
    EmployeeModule,
    IntegrationsModule,
    // P0-b: konfigurasi multer untuk upload lampiran cuti (memoryStorage +
    // limit 5MB). Validasi mimetype dilakukan di LeaveService.saveLeaveDocument
    // agar klien menerima 400 dengan pesan Indonesia (bukan error multer 500).
    MulterModule.register({
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  ],
  controllers: [
    AttendanceController,
    ShiftController,
    OvertimeController,
    OvertimeApiController,
    OvertimeRecordsApiController,
    LeaveController,
    BiometricController,
    LiveTrackingController,
    ShiftRotationController,
  ],
  providers: [
    AttendanceService,
    ShiftService,
    OvertimeService,
    LeaveService,
    BiometricService,
    LivenessService,
    FacePipelineService,
    LiveTrackingService,
    ShiftRotationService,
    QrTokenService,
    AuditService,
    PayrollAdjustmentService,
    {
      provide: FACE_PROVIDER_TOKEN,
      useFactory: (config: ConfigService) => createFaceProvider(config),
      inject: [ConfigService],
    },
  ],
  exports: [
    AttendanceService,
    ShiftService,
    OvertimeService,
    LeaveService,
    BiometricService,
    LivenessService,
    LiveTrackingService,
    ShiftRotationService,
    // EssModule mendeklarasikan ulang AttendanceService sebagai provider,
    // sehingga QrTokenService (dependency AttendanceService) harus diekspor.
    QrTokenService,
  ],
})
export class AttendanceModule {}
