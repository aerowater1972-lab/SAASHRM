import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { PayrollReportService } from '../services/payroll-report.service';

@ApiTags('Payroll - Reports')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('payroll/reports')
export class PayrollReportController {
  constructor(private readonly reportService: PayrollReportService) {}

  @Get('overview')
  @Permissions('payroll:run:read')
  @ApiOperation({
    summary:
      'Dasbor payroll report: ringkasan run, breakdown komponen biaya gaji, tren, gaji per jabatan, reimbursement/lembur/pinjaman',
  })
  @ApiQuery({ name: 'runId', required: false, description: 'ID payroll run (default: run terakhir)' })
  @ApiQuery({ name: 'year', required: false, description: 'Tahun untuk metrik reimbursement/lembur (default: tahun berjalan)' })
  getOverview(
    @TenantId() tenantId: string,
    @Query('runId') runId?: string,
    @Query('year') year?: string,
  ) {
    return this.reportService.getOverview(tenantId, {
      runId: runId || undefined,
      year: year ? parseInt(year, 10) : undefined,
    });
  }

  @Get('runs/:id/export.csv')
  @Permissions('payroll:report:export')
  @ApiOperation({ summary: 'Ekspor detail payroll run (per karyawan) ke CSV/Excel' })
  async exportRunCsv(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { csv, runName } = await this.reportService.exportRunCsv(tenantId, id);
    const safeName = runName.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="payroll-report-${safeName}-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return csv;
  }
}
