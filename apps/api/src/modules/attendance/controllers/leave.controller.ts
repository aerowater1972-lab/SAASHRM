import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Res,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes, ApiQuery, ApiBody } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { LeaveService } from '../services/leave.service';
import { CreateLeaveTypeDto } from '../dto/create-leave-type.dto';
import { CreateLeaveRequestDto } from '../dto/create-leave-request.dto';
import { LeaveFilterDto } from '../dto/leave-filter.dto';
import { ApplyCarryForwardDto } from '../dto/apply-carry-forward.dto';
import { AdjustLeaveBalanceDto } from '../dto/adjust-leave-balance.dto';
import { CreateLeaveApprovalLevelDto } from '../dto/leave-approval-level.dto';
import { BulkApproveLeaveDto } from '../dto/bulk-approve-leave.dto';
import { CreateLeaveOnBehalfDto } from '../dto/create-leave-on-behalf.dto';
import { CreateLeaveDelegationDto } from '../dto/create-leave-delegation.dto';
import { ConvertOvertimeToLeaveDto } from '../dto/convert-overtime-to-leave.dto';
import { EncashLeaveBalanceDto } from '../dto/encash-leave-balance.dto';

@ApiTags('Leave Management')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('attendance')
export class LeaveController {
  constructor(private readonly leaveService: LeaveService) {}

  @Post('leave-types')
  @Permissions('leave-types:create')
  @ApiOperation({ summary: 'Create a new leave type' })
  createLeaveType(@TenantId() tenantId: string, @Body() dto: CreateLeaveTypeDto) {
    return this.leaveService.createLeaveType(tenantId, dto);
  }

  @Get('leave-types')
  @Permissions('leave-types:read')
  @ApiOperation({ summary: 'Get all leave types' })
  findAllLeaveTypes(@TenantId() tenantId: string) {
    return this.leaveService.findAllLeaveTypes(tenantId);
  }

  @Put('leave-types/:id')
  @Permissions('leave-types:update')
  @ApiOperation({ summary: 'Update leave type' })
  updateLeaveType(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateLeaveTypeDto>,
  ) {
    return this.leaveService.updateLeaveType(tenantId, id, dto);
  }

  @Get('balances')
  @Permissions('leave-balances:read')
  @ApiOperation({ summary: 'Get employee leave balances' })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'year', required: false })
  getBalances(
    @TenantId() tenantId: string,
    @Query('employeeId') employeeId?: string,
    @Query('year') year?: string,
  ) {
    return this.leaveService.getBalances(
      tenantId,
      employeeId!,
      year ? parseInt(year, 10) : undefined,
    );
  }

  @Post('balances/apply-carry-forward')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'Apply leave balance carry forward from one year to the next (FR-13/BR-03)' })
  applyCarryForward(@TenantId() tenantId: string, @Body() dto: ApplyCarryForwardDto) {
    return this.leaveService.applyCarryForward(tenantId, dto.fromYear, dto.toYear);
  }

  @Post('balances/expire-carry-forward')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'P1(f): eksekusi kedaluwarsa carry-forward sesuai kebijakan carryForwardExpiry tiap jenis (manual trigger cron)' })
  expireCarryForward(@TenantId() tenantId: string) {
    return this.leaveService.expireCarryForward(tenantId);
  }

  @Post('balances/adjust')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'P1(h): Time Off Transaction — penyesuaian saldo cuti per karyawan (delta signed pada totalEntitled)' })
  adjustBalance(@TenantId() tenantId: string, @Body() dto: AdjustLeaveBalanceDto) {
    return this.leaveService.adjustLeaveBalance(tenantId, dto);
  }

  @Post('balances/accrue-annual')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'Berikan jatah 12 hari pada yang >= 12 bulan masa kerja dan belum punya saldo (manual trigger cron)' })
  accrueAnnual(@TenantId() tenantId: string) {
    return this.leaveService.accrueAnnualEntitlement(tenantId);
  }

  @Get('long-leave/status')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'Kelayakan + sisa cuti panjang 6 tahun (UU 13/2003 Art 79)' })
  @ApiQuery({ name: 'employeeId', required: true })
  getLongLeaveStatus(@TenantId() tenantId: string, @Query('employeeId') employeeId: string) {
    return this.leaveService.getLongLeaveStatus(tenantId, employeeId);
  }

  @Get('sick-pay/status')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'Jadwal persen upah sakit berkepanjangan (UU 13/2003 Art 93)' })
  @ApiQuery({ name: 'employeeId', required: true })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  getSickPayStatus(
    @TenantId() tenantId: string,
    @Query('employeeId') employeeId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.leaveService.getSickPayStatus(tenantId, employeeId, new Date(startDate), new Date(endDate));
  }

  @Post('leave-requests')
  @Permissions('leave-requests:create')
  @ApiOperation({ summary: 'Create leave request' })
  createLeaveRequest(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateLeaveRequestDto,
  ) {
    return this.leaveService.createLeaveRequest(tenantId, employeeId, dto);
  }

  // P0-b: upload lampiran pendukung (surat dokter dsb.) sebelum submit —
  // hasilnya berupa data URL yang dikirim sebagai `documentUrl` pada create.
  @Post('leave-requests/document')
  @Permissions('leave-requests:create', 'ess:leave:create')
  @ApiOperation({ summary: 'Upload lampiran pengajuan cuti (PDF/JPG/PNG/WEBP, maks 5MB)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadLeaveDocument(@UploadedFile() file?: Express.Multer.File) {
    return this.leaveService.saveLeaveDocument(file);
  }

  @Get('leave-requests')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'Get leave requests with filters' })
  findAllRequests(
    @TenantId() tenantId: string,
    @Query() filters: LeaveFilterDto,
  ) {
    return this.leaveService.findAllRequests(tenantId, filters);
  }

  @Get('leave-requests/:id')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'Get leave request by ID' })
  findOneRequest(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.leaveService.findOneRequest(tenantId, id);
  }

  @Put('leave-requests/:id')
  @Permissions('leave-requests:update')
  @ApiOperation({ summary: 'Cancel leave request' })
  cancelRequest(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.leaveService.cancelRequest(tenantId, id, employeeId);
  }

  @Put('leave-requests/:id/approve')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'Approve leave request' })
  @ApiQuery({ name: 'notes', required: false })
  approveRequest(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') approverId: string,
    @Query('notes') notes?: string,
  ) {
    return this.leaveService.approveRequest(tenantId, id, approverId, notes);
  }
  // ===================== P1(d): Multi-level approval =====================

  @Get('approval-levels')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'P1(d): daftar jenjang approval (Manager -> Director -> ...)' })
  listApprovalLevels(@TenantId() tenantId: string) {
    return this.leaveService.listApprovalLevels(tenantId);
  }

  @Post('approval-levels')
  @Permissions('leave-types:create')
  @ApiOperation({ summary: 'P1(d): definisikan satu jenjang approval' })
  createApprovalLevel(@TenantId() tenantId: string, @Body() dto: CreateLeaveApprovalLevelDto) {
    return this.leaveService.createApprovalLevel(tenantId, dto);
  }

  @Delete('approval-levels/:levelId')
  @Permissions('leave-types:create')
  @ApiOperation({ summary: 'P1(d): hapus jenjang approval' })
  deleteApprovalLevel(@TenantId() tenantId: string, @Param('levelId') levelId: string) {
    return this.leaveService.deleteApprovalLevel(tenantId, levelId);
  }

  @Get('leave-requests/:id/approval-progress')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'P1(d): progres approval berjenjang sebuah pengajuan' })
  getApprovalProgress(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.leaveService.getApprovalProgress(tenantId, id);
  }

  @Post('leave-requests/:id/approval-levels/:levelId/approve')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'P1(d): setujui satu jenjang approval' })
  @ApiQuery({ name: 'note', required: false })
  approveLevel(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('levelId') levelId: string,
    @CurrentUser('sub') approverId: string,
    @Query('note') note?: string,
  ) {
    return this.leaveService.decideApprovalLevel(tenantId, id, levelId, approverId, 'approve', note);
  }

  @Post('leave-requests/:id/approval-levels/:levelId/reject')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'P1(d): tolak satu jenjang approval (menggagalkan pengajuan)' })
  @ApiQuery({ name: 'note', required: false })
  rejectLevel(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('levelId') levelId: string,
    @CurrentUser('sub') approverId: string,
    @Query('note') note?: string,
  ) {
    return this.leaveService.decideApprovalLevel(tenantId, id, levelId, approverId, 'reject', note);
  }

  @Post('leave-requests/:id/approval-levels/:levelId/skip')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'P1(d): lewati satu jenjang approval (skip)' })
  @ApiQuery({ name: 'note', required: false })
  skipLevel(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('levelId') levelId: string,
    @CurrentUser('sub') approverId: string,
    @Query('note') note?: string,
  ) {
    return this.leaveService.decideApprovalLevel(tenantId, id, levelId, approverId, 'skip', note);
  }



  @Post('leave-requests/:id/escalate')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'Escalate an urgent (H-1/same-day) leave request for extra approval (BR-04)' })
  escalateRequest(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') escalatedBy: string,
  ) {
    return this.leaveService.escalateRequest(tenantId, id, escalatedBy);
  }

  @Put('leave-requests/:id/reject')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'Reject leave request with reason' })
  @ApiQuery({ name: 'reason', required: true })
  rejectRequest(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') approverId: string,
    @Query('reason') reason: string,
  ) {
    return this.leaveService.rejectRequest(tenantId, id, approverId, reason);
  }

  @Get('leave-requests/pending-approval')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'Get pending leave requests for approval (manager inbox)' })
  getPendingApprovals(
    @TenantId() tenantId: string,
    @CurrentUser('sub') approverId: string,
  ) {
    return this.leaveService.getPendingApprovals(tenantId, approverId);
  }

  // ==========================================================================
  // P2 ENDPOINTS — bulk approve, export CSV, on-behalf, delegasi, encashment,
  // konversi lembur, kalender perusahaan, assignment department.
  // ==========================================================================

  @Post('leave-requests/bulk-approve')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'P2(i): setujui banyak pengajuan cuti sekaligus' })
  bulkApprove(
    @TenantId() tenantId: string,
    @CurrentUser('sub') approverId: string,
    @Body() dto: BulkApproveLeaveDto,
  ) {
    return this.leaveService.bulkApproveRequests(tenantId, dto.ids, approverId, dto.notes);
  }

  @Get('leave-requests/export')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'P2(j): export daftar pengajuan cuti ke CSV' })
  async exportCsv(
    @TenantId() tenantId: string,
    @Query() filters: LeaveFilterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.leaveService.exportRequestsCsv(tenantId, filters);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="leave-requests-${new Date().toISOString().slice(0, 10)}.csv"`);
    return csv;
  }

  @Post('leave-requests/on-behalf')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'P2(k): HR mengajukan cuti atas nama karyawan' })
  createOnBehalf(@TenantId() tenantId: string, @Body() dto: CreateLeaveOnBehalfDto) {
    return this.leaveService.createLeaveOnBehalf(tenantId, dto);
  }

  @Post('leave-approvals/delegations')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'P2(l): buat delegasi approval cuti (atasan cuti -> delegate)' })
  createDelegation(@TenantId() tenantId: string, @Body() dto: CreateLeaveDelegationDto) {
    return this.leaveService.createDelegation(tenantId, dto);
  }

  @Get('leave-approvals/delegations')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'P2(l): daftar delegasi approval' })
  @ApiQuery({ name: 'delegateId', required: false })
  findDelegations(
    @TenantId() tenantId: string,
    @Query('delegateId') delegateId?: string,
  ) {
    return this.leaveService.findDelegations(tenantId, delegateId);
  }

  @Delete('leave-approvals/delegations/:id')
  @Permissions('leave-requests:approve')
  @ApiOperation({ summary: 'P2(l): cabut delegasi approval' })
  revokeDelegation(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.leaveService.revokeDelegation(tenantId, id);
  }

  @Post('balances/encash')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'P2(m): encashment sisa saldo cuti menjadi tunjangan (resign)' })
  encashBalance(@TenantId() tenantId: string, @Body() dto: EncashLeaveBalanceDto) {
    return this.leaveService.encashLeaveBalance(tenantId, dto);
  }

  @Post('balances/convert-overtime')
  @Permissions('leave-balances:update')
  @ApiOperation({ summary: 'P2(q): konversi menit lembur terbayar menjadi hari cuti (time off in lieu)' })
  convertOvertime(@TenantId() tenantId: string, @Body() dto: ConvertOvertimeToLeaveDto) {
    return this.leaveService.convertOvertimeToLeave(tenantId, dto);
  }

  @Get('company-calendar')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'P2(n): kalender cuti perusahaan (seluruh department, untuk HR)' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getCompanyCalendar(
    @TenantId() tenantId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.leaveService.getCompanyCalendar(tenantId, startDate, endDate);
  }

  @Get('leave-types/:id/assignments')
  @Permissions('leave-types:read')
  @ApiOperation({ summary: 'P2(p): daftar department yang boleh mengajukan jenis cuti ini' })
  getAssignments(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.leaveService.findLeaveTypeAssignments(tenantId, id);
  }

  @Put('leave-types/:id/assignments')
  @Permissions('leave-types:update')
  @ApiOperation({ summary: 'P2(p): set daftar department untuk jenis cuti (replace; kosongkan = global)' })
  @ApiBody({ type: [String] })
  setAssignments(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() body: { departmentIds: string[] },
  ) {
    return this.leaveService.setLeaveTypeAssignments(tenantId, id, body.departmentIds ?? []);
  }

  @Get('team-calendar')
  @Permissions('leave-requests:read')
  @ApiOperation({ summary: 'Get team leave calendar' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getTeamCalendar(
    @TenantId() tenantId: string,
    @CurrentUser('sub') managerId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.leaveService.getTeamCalendar(tenantId, managerId, startDate, endDate);
  }
}
