import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { FeaturesGuard } from '@common/guards/features.guard';
import { PlatformAdminGuard } from '@common/guards/platform-admin.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Features } from '@common/decorators/features.decorator';
import { PlatformService } from '../services/platform.service';
import { PlatformSupportService } from '../services/platform-support.service';
import {
  AddTicketNoteDto,
  CreateIncidentDto,
  CreateTicketDto,
  TicketListQueryDto,
  UpdateIncidentDto,
  UpdateTicketDto,
} from '../dto/platform-operations.dto';
import { PlatformAuditService } from '../services/platform-audit.service';

@ApiTags('Platform Operations')
@ApiBearerAuth()
@UseGuards(AuthGuard, PlatformAdminGuard, PermissionGuard, FeaturesGuard)
@Controller('admin/platform')
export class PlatformController {
  constructor(
    private readonly platformService: PlatformService,
    private readonly supportService: PlatformSupportService,
    private readonly auditService: PlatformAuditService,
  ) {}

  // ---------- OVERVIEW & HEALTH ----------

  @Get('overview')
  @Permissions('platform:health:read')
  @ApiOperation({ summary: 'Ringkasan platform: tenant, revenue, operasi, proses API' })
  overview() {
    return this.platformService.getOverview();
  }

  @Get('health')
  @Permissions('platform:health:read')
  @ApiOperation({ summary: 'Health seluruh tenant + risk level' })
  health() {
    return this.platformService.getTenantHealth();
  }

  @Post('health/ping')
  @Permissions('platform:health:update')
  @ApiOperation({ summary: 'Ambil snapshot health nyata (semua tenant atau satu tenant)' })
  pingHealth(@Body('tenantId') tenantId?: string) {
    return this.platformService.pingHealth(tenantId);
  }

  @Get('access-logs')
  @Permissions('platform:access-log:read')
  @ApiOperation({ summary: 'Audit akses platform (read/write) dengan paginasi' })
  accessLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('actorId') actorId?: string,
    @Query('resource') resource?: string,
  ) {
    return this.platformService.listAccessLogs({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
      actorId,
      resource,
    });
  }

  // ---------- INCIDENTS ----------

  @Get('incidents')
  @Permissions('platform:incident:read')
  @ApiOperation({ summary: 'Daftar incident platform' })
  listIncidents(@Query('status') status?: string) {
    return this.platformService.listIncidents(status);
  }

  @Post('incidents')
  @Permissions('platform:incident:create')
  @ApiOperation({ summary: 'Buat incident manual' })
  createIncident(@Body() dto: CreateIncidentDto) {
    return this.platformService.createIncident(dto);
  }

  @Post('incidents/detect')
  @Permissions('platform:incident:update')
  @ApiOperation({ summary: 'Jalankan deteksi incident otomatis sekarang' })
  async detectIncidents() {
    const created = await this.platformService.detectIncidents();
    return { created };
  }

  @Put('incidents/:id')
  @Permissions('platform:incident:update')
  @ApiOperation({ summary: 'Acknowledge/resolve incident' })
  updateIncident(@Param('id') id: string, @Body() dto: UpdateIncidentDto) {
    return this.platformService.updateIncident(id, dto);
  }

  // ---------- SUPPORT TICKETS ----------

  @Get('support/tickets')
  @Permissions('platform:support:read')
  @ApiOperation({ summary: 'Daftar support ticket tenant' })
  listTickets(@Query() query: TicketListQueryDto) {
    return this.supportService.list(query);
  }

  @Get('support/tickets/stats')
  @Permissions('platform:support:read')
  @ApiOperation({ summary: 'Statistik support ticket & SLA' })
  ticketStats() {
    return this.supportService.stats();
  }

  @Get('support/tickets/:id')
  @Permissions('platform:support:read')
  @ApiOperation({ summary: 'Detail support ticket + catatan internal' })
  getTicket(@Param('id') id: string) {
    return this.supportService.get(id);
  }

  @Post('support/tickets')
  @Permissions('platform:support:create')
  @ApiOperation({ summary: 'Buat support ticket untuk tenant' })
  createTicket(@Body() dto: CreateTicketDto, @CurrentUser('sub') actorId: string) {
    return this.supportService.create(dto, actorId, dto.tenantId);
  }

  @Put('support/tickets/:id')
  @Permissions('platform:support:update')
  @ApiOperation({ summary: 'Update status/assignee/resolusi ticket' })
  updateTicket(
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.supportService.update(id, dto, actorId);
  }

  @Post('support/tickets/:id/notes')
  @Permissions('platform:support:update')
  @ApiOperation({ summary: 'Tambah catatan internal ticket' })
  addNote(
    @Param('id') id: string,
    @Body() dto: AddTicketNoteDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.supportService.addNote(id, dto, actorId);
  }

  // ---------- SLA ESCALATION & QUOTA ----------

  @Post('support/escalate')
  @Permissions('platform:support:update')
  @ApiOperation({ summary: 'Jalankan escasi SLA tiket yang terlampaui sekarang' })
  async escalateSla() {
    return this.supportService.escalateSlaBreaches();
  }

  @Get('quota-warnings')
  @Permissions('platform:health:read')
  @ApiOperation({ summary: 'Cek peringatan kuota paket tenant (usage vs limit)' })
  quotaWarnings() {
    return this.supportService.checkQuotaWarnings();
  }

  // ---------- AUDIT ENTRIES (TAMPER-EVIDENT) ----------

  @Get('audit/entries')
  @Permissions('platform:access-log:read')
  @ApiOperation({ summary: 'Daftar entri audit platform dengan hash chain (tamper-evident)' })
  auditEntries(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('actorId') actorId?: string,
    @Query('resource') resource?: string,
    @Query('tenantId') tenantId?: string,
  ) {
    return this.auditService.list({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
      actorId,
      resource,
      tenantId,
    });
  }

  @Get('audit/verify')
  @Permissions('platform:access-log:read')
  @ApiOperation({ summary: 'Verifikasi integritas hash chain entri audit platform' })
  async verifyAudit() {
    return this.auditService.verifyChain();
  }

  @Get('audit/export')
  @Permissions('platform:access-log:read')
  @ApiOperation({ summary: 'Export entri audit platform ke CSV' })
  async auditExport(@Res() res: any) {
    const { data } = await this.auditService.list({ page: 1, limit: 100000 });
    const header = ['sequence','createdAt','actorId','actorEmail','tenantId','action','resource','resourceId','hash','previousHash'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [header.join(',')];
    for (const e of data) {
      lines.push([
        e.sequence, e.createdAt, e.actorId, e.actorEmail, e.tenantId,
        e.action, e.resource, e.resourceId, e.hash, e.previousHash,
      ].map(esc).join(','));
    }
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="platform-audit.csv"',
    });
    res.send(lines.join('\n'));
  }

  @Get('features/demo')
  @Permissions('platform:health:read')
  @Features('analytics')
  @ApiOperation({ summary: 'Demo enforcement fitur per paket (coba ganti fitur)' })
  featureDemo() {
    return { allowed: true, message: 'Fitur analytics tersedia untuk tenant ini' };
  }
}
