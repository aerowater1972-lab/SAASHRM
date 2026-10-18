import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  Headers,
  Req,
  Res,
  UseGuards,
  UnauthorizedException,
  RawBodyRequest,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader, ApiParam, ApiQuery } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { BiometricService } from '../services/biometric.service';
import { LivenessService } from '../services/liveness.service';
import { FacePipelineService } from '../services/face-pipeline.service';
import {
  EnrollBiometricDto,
  VerifyFaceDto,
  DeviceClockInDto,
  AdminEnrollBiometricDto,
} from '../dto/biometric.dto';
import { VerifyLivenessDto } from '../dto/liveness.dto';
import { StartFaceSessionDto, CompleteFaceSessionDto } from '../dto/face-pipeline.dto';

@ApiTags('Attendance - Biometric')
@Controller('attendance/biometric')
export class BiometricController {
  constructor(
    private readonly biometricService: BiometricService,
    private readonly livenessService: LivenessService,
    private readonly facePipeline: FacePipelineService,
  ) {}

  @Post('enroll')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enroll a fingerprint template or face embedding for the current user' })
  enroll(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: EnrollBiometricDto,
  ) {
    return this.biometricService.enroll(
      tenantId,
      employeeId,
      dto.type,
      dto.reference,
      dto.deviceId,
      dto.livenessToken,
    );
  }

  @Post('verify')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify a probe face embedding against the current user enrollment (on-prem)' })
  async verify(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: VerifyFaceDto,
  ) {
    await this.livenessService.assertToken(tenantId, employeeId, dto.livenessToken);
    return this.biometricService.verifyFace(tenantId, employeeId, dto.embedding);
  }

  // ====================== LIVENESS CHALLENGE (anti-spoof) ======================

  @Post('liveness/challenge')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Minta liveness challenge (urutan gerakan acak: BLINK/TURN_HEAD) sebelum verifikasi wajah',
  })
  createLivenessChallenge(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.livenessService.createChallenge(tenantId, employeeId);
  }

  @Post('liveness/verify')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Tukar gerakan liveness yang selesai menjadi token HMAC sekali pakai',
  })
  verifyLiveness(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: VerifyLivenessDto,
  ) {
    return this.livenessService.verifyChallenge(
      tenantId,
      employeeId,
      dto.challengeId,
      dto.events,
    );
  }

  // ============ SERVER-SIDE FACE PIPELINE (P0 batch 2) ============
  // Liveness & embedding dinilai/dihitung SERVER via provider (mock/vendor),
  // bukan klaim klien. Token yang diterbitkan dipakai enroll/verify/clock.

  @Post('face/session/start')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mulai sesi tangkap wajah server-side (mengembalikan sessionId + jumlah frame minimum)',
  })
  startFaceSession(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: StartFaceSessionDto,
  ) {
    return this.facePipeline.startSession(tenantId, employeeId, dto.purpose);
  }

  @Post('face/session/complete')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Unggah rangkaian frame wajah → server menilai liveness + mengekstrak embedding, terbitkan token server-verified',
  })
  completeFaceSession(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CompleteFaceSessionDto,
  ) {
    return this.facePipeline.completeSession(tenantId, employeeId, dto.sessionId, dto.frames);
  }

  @Get('face/pipeline/status')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('ess:attendance:clock')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Status pipeline wajah server-side (aktif? provider apa?)' })
  facePipelineStatus() {
    return { enabled: this.facePipeline.enabled, provider: this.facePipeline.providerName };
  }

  /**
   * HR/admin: daftar sesi verifikasi wajah (FaceLivenessSession) untuk
   * memantau proses verifikasi dan potensi anomali (paritas Talenta
   * Liveness Validation dashboard).
   */
  @Get('face/session/history')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll', 'attendance:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Daftar sesi verifikasi wajah untuk review HR (liveness history)' })
  @ApiQuery({ name: 'employeeId', required: false, description: 'Filter per karyawan' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter status: PENDING | VERIFIED | FAILED' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Batas data per halaman (max 100)' })
  @ApiQuery({ name: 'cursor', required: false, description: 'Kursor halaman berikutnya' })
  listFaceSessions(
    @TenantId() tenantId: string,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.facePipeline.listSessions(tenantId, {
      employeeId,
      status,
      limit: limit ? parseInt(limit, 10) : undefined,
      cursor,
    });
  }

  @Post('admin/enroll')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: enroll a fingerprint template or face embedding for an arbitrary employee' })
  adminEnroll(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') actorEmployeeId: string,
    @Body() dto: AdminEnrollBiometricDto,
  ) {
    return this.biometricService.enroll(
      tenantId,
      dto.employeeId,
      dto.type,
      dto.reference,
      dto.deviceId,
      dto.livenessToken,
      actorEmployeeId,
    );
  }

  @Get('admin/devices')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: list registered machines (no secrets)' })
  listDevices(@TenantId() tenantId: string) {
    return this.biometricService.listDevices(tenantId);
  }

  @Get('admin/:employeeId')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:read')
  @ApiBearerAuth()
  @ApiParam({ name: 'employeeId', description: 'Target employee id' })
  @ApiOperation({ summary: 'Admin: list biometric credentials for an employee' })
  listForEmployee(
    @TenantId() tenantId: string,
    @Param('employeeId') employeeId: string,
  ) {
    return this.biometricService.listForEmployee(tenantId, employeeId);
  }

  @Patch('admin/credential/:id')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll')
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Biometric credential id' })
  @ApiOperation({ summary: 'Admin: activate or deactivate a biometric credential' })
  setActive(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.biometricService.setActive(tenantId, id, body.isActive);
  }

  @Delete('admin/credential/:id')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll')
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Biometric credential id' })
  @ApiOperation({ summary: 'Admin: permanently delete a biometric credential' })
  remove(
    @TenantId() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.biometricService.remove(tenantId, id);
  }

  // Attendance machine push — authenticated via HMAC device signature, NOT a user JWT.
  @Post('device/clock-in')
  @ApiHeader({ name: 'x-device-signature', required: true, description: 'HMAC-SHA256 of the signed payload' })
  @ApiHeader({ name: 'x-tenant-id', required: true })
  @ApiOperation({ summary: 'Clock in from an attendance machine (fingerprint verified on-device)' })
  deviceClockIn(
    @TenantId() tenantId: string,
    @Headers('x-device-id') deviceId: string,
    @Headers('x-device-signature') signature: string,
    @Body() dto: DeviceClockInDto,
  ) {
    if (!signature) {
      throw new UnauthorizedException('Missing device signature');
    }
    return this.biometricService.deviceClockIn(tenantId, deviceId, dto, signature);
  }

  // Batch log ingestion (ADMS-style push, in/out, PIN→employee mapping).
  @Post('device/logs')
  @ApiHeader({ name: 'x-device-signature', required: true, description: 'HMAC-SHA256 of `${deviceId}|${canonicalJson}`' })
  @ApiHeader({ name: 'x-device-key', required: false, description: 'Per-device API key from registration' })
  @ApiOperation({ summary: 'Ingest batch attendance logs from a registered machine' })
  ingestDeviceLogs(
    @TenantId() tenantId: string,
    @Headers('x-device-id') deviceId: string,
    @Headers('x-device-key') apiKey: string | undefined,
    @Headers('x-device-signature') signature: string,
    @Body() body: { logs: Array<{ deviceId?: string; employeeId?: string; devicePin?: string; ts: number; direction: 'in' | 'out'; photo?: string }> },
  ) {
    if (!signature) {
      throw new UnauthorizedException('Missing device signature');
    }
    return this.biometricService.ingestDeviceLogs(tenantId, deviceId, apiKey, body?.logs ?? [], signature);
  }

  @Post('admin/devices')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: register a fingerprint machine (apiKey returned once)' })
  registerDevice(
    @TenantId() tenantId: string,
    @Body() dto: { deviceId: string; name: string; location?: string; vendor?: string },
  ) {
    return this.biometricService.registerDevice(tenantId, dto);
  }

  @Post('admin/devices/:id/key/rotate')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: rotate machine API key (raw key returned once)' })
  rotateDeviceKey(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.biometricService.rotateDeviceKey(tenantId, id);
  }

  @Patch('admin/devices/:id')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('attendance:biometric:enroll')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: activate/deactivate a machine' })
  setDeviceActive(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.biometricService.setDeviceActive(tenantId, id, body.isActive);
  }

  // ============ VENDOR DEVICE PUSH (ZKTeco/Solution/Fingerspot/Hikvision) ============
  // Mesin dikonfigurasi mem-push ke URL ini memakai protokol pabriknya
  // (ADMS /iclock/cdata atau HTTP-notify Hikvision). Tanpa AuthGuard: auth
  // memakai comm key per mesin (pushcommkey / x-comm-key → sha256 apiKeyHash).
  // tenantId tertanam di URL karena mesin hanya bisa mengirim SN, bukan JWT.

  private async handleVendorPush(
    tenantId: string,
    vendor: string,
    req: RawBodyRequest<Request>,
    res: Response,
    query: Record<string, string | undefined>,
  ) {
    const raw = req.rawBody;
    const body = req.body as unknown;
    const bodyText =
      typeof raw === 'string'
        ? raw
        : Buffer.isBuffer(raw)
          ? raw.toString('utf8')
          : typeof body === 'string'
            ? body
            : body && typeof body === 'object' && Object.keys(body as object).length > 0
              ? JSON.stringify(body)
              : '';
    const result = await this.biometricService.ingestVendorPush(tenantId, vendor, {
      sn: String(query.SN ?? query.sn ?? ''),
      method: req.method,
      query,
      headers: req.headers as unknown as Record<string, string | undefined>,
      bodyText,
    });
    res.status(result.httpStatus).type(result.contentType);
    return result.body;
  }

  // --- ZKTeco ADMS: GET = handshake (options=all), POST = ATTLOG ---

  @Get('device/:tenantId/zkteco/cdata')
  @ApiOperation({ summary: 'ZKTeco ADMS handshake (GET /iclock/cdata?SN=...&options=all)' })
  @ApiParam({ name: 'tenantId' })
  zkTechHandshake(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'ZKTECO', req, res, query);
  }

  @Post('device/:tenantId/zkteco/cdata')
  @ApiOperation({ summary: 'ZKTeco ADMS push data (POST /iclock/cdata?SN=...&table=ATTLOG)' })
  @ApiParam({ name: 'tenantId' })
  zkTechPush(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'ZKTECO', req, res, query);
  }

  // --- Fingerspot (firmware ADMS-ZK): sama seperti jalur ZKTeco ---

  @Get('device/:tenantId/fingerspot/cdata')
  @ApiOperation({ summary: 'Fingerspot ADMS handshake (kompatibel ZKTeco /iclock/cdata)' })
  @ApiParam({ name: 'tenantId' })
  fingerspotHandshake(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'FINGERSPOT', req, res, query);
  }

  @Post('device/:tenantId/fingerspot/cdata')
  @ApiOperation({ summary: 'Fingerspot ADMS push ATTLOG (kompatibel ZKTeco)' })
  @ApiParam({ name: 'tenantId' })
  fingerspotPush(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'FINGERSPOT', req, res, query);
  }

  // --- Solution (ADMS Function, protokol sama dengan ZK) ---

  @Get('device/:tenantId/solution/cdata')
  @ApiOperation({ summary: 'Solution ADMS handshake (WebServerIP → /iclock/cdata)' })
  @ApiParam({ name: 'tenantId' })
  solutionHandshake(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'SOLUTION', req, res, query);
  }

  @Post('device/:tenantId/solution/cdata')
  @ApiOperation({ summary: 'Solution ADMS push ATTLOG' })
  @ApiParam({ name: 'tenantId' })
  solutionPush(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'SOLUTION', req, res, query);
  }

  // --- Hikvision ISAPI HTTP-notify (XML EventNotificationAlert / JSON AcsEvent) ---

  @Post('device/:tenantId/hikvision/event')
  @ApiOperation({
    summary:
      'Hikvision HTTP-notify event (XML EventNotificationAlert atau JSON AcsEvent.InfoList); ?direction=out bila URL pulang terpisah',
  })
  @ApiParam({ name: 'tenantId' })
  hikvisionEvent(
    @Param('tenantId') tenantId: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: RawBodyRequest<Request>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.handleVendorPush(tenantId, 'HIKVISION', req, res, query);
  }
}
