import { Controller, Get, Put, Post, Param, Query, Body, UseGuards, Res } from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser, JwtUser } from '@common/decorators/current-user.decorator';
import { PayslipService, PayslipViewer } from '../services/payslip.service';
import { PdfPayslipService } from '../services/pdf-payslip.service';
import type { Response } from 'express';

@ApiTags('Payroll - Payslips')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('payroll/payslips')
export class PayslipController {
  constructor(
    private readonly payslipService: PayslipService,
    private readonly pdfPayslipService: PdfPayslipService,
  ) {}

  private viewerOf(user?: JwtUser): PayslipViewer {
    return { employeeId: user?.employeeId ?? null, permissions: user?.permissions ?? [] };
  }

  @Get()
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Get payslips with filters' })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'runId', required: false })
  @ApiQuery({ name: 'periodId', required: false })
  findAll(
    @TenantId() tenantId: string,
    @Query('employeeId') employeeId?: string,
    @Query('runId') runId?: string,
    @Query('periodId') periodId?: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.payslipService.findAll(tenantId, this.viewerOf(user), { employeeId, runId, periodId });
  }

  @Get(':id')
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Get payslip by ID' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.payslipService.findOne(tenantId, id, this.viewerOf(user));
  }

  @Get(':id/pdf')
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Generate payslip PDF (standard Flexy format)' })
  generatePdf(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.payslipService.generatePdf(tenantId, id, this.viewerOf(user));
  }

  @Get(':id/pdf/standard')
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Generate payslip PDF (PP 35/2021 Art 90 compliant standard format)' })
  async generateStandardPdf(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
    @Res() res?: Response,
  ) {
    const pdfBuffer = await this.pdfPayslipService.generatePayslipPdf(id, tenantId);
    if (res) {
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="payslip-standard-${id}.pdf"`,
        'Content-Length': pdfBuffer.length,
      });
      return res.send(pdfBuffer);
    }
    return pdfBuffer;
  }

  @Get(':id/pdf-with-password')
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Generate payslip PDF protected by password (default: NIK)' })
  @ApiQuery({ name: 'password', required: false })
  generatePdfWithPassword(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Query('password') password?: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.payslipService.generatePdfWithPassword(
      tenantId,
      id,
      this.viewerOf(user),
      password,
    );
  }

  @Post('bulk-send')
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Mass distribute payslips via email (payroll admin only)' })
  bulkSend(
    @TenantId() tenantId: string,
    @CurrentUser() user?: JwtUser,
    @Body() data?: {
      runId?: string;
      periodId?: string;
      employeeIds?: string[];
      password?: string;
      sendEmail?: boolean;
    },
  ) {
    return this.payslipService.bulkSend(tenantId, this.viewerOf(user), data ?? {});
  }

  @Put(':id/acknowledge')
  @Permissions('payroll:payslip:acknowledge')
  @ApiOperation({ summary: 'Employee acknowledges payslip' })
  acknowledge(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.payslipService.acknowledge(tenantId, id, employeeId);
  }

  @Post(':id/send-email')
  @Permissions('payroll:payslip:read')
  @ApiOperation({ summary: 'Email payslip PDF (default: employee registered email)' })
  sendEmail(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
    @Body() data?: { to?: string },
  ) {
    return this.payslipService.sendEmail(tenantId, id, this.viewerOf(user), data?.to);
  }
}
