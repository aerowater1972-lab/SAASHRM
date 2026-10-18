import { Controller, Get, Post, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NotFoundException } from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { PayslipService } from '@modules/payroll/services/payslip.service';

// BR-04: ESS shows only payslips from payroll runs that are APPROVED.
const VISIBLE_RUN_STATUSES = ['APPROVED'];

@ApiTags('ESS - Payslips')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/payslips')
export class PayslipEssController {
  constructor(private readonly payslipService: PayslipService) {}

  @Get()
  @Permissions('ess:payslip:read')
  @ApiOperation({ summary: 'My payslips list (BR-04: approved runs only)' })
  async getPayslips(@TenantId() tenantId: string, @CurrentUser('employeeId') employeeId: string) {
    const payslips = await this.payslipService.findAll(tenantId, { employeeId, permissions: [] }, {});
    return (payslips as any[]).filter((p) => VISIBLE_RUN_STATUSES.includes(p.run?.status));
  }

  @Get(':id')
  @Permissions('ess:payslip:read')
  @ApiOperation({ summary: 'Payslip detail (BR-04: approved runs only)' })
  async getPayslip(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    const payslip = await this.payslipService.findOne(tenantId, id, { employeeId, permissions: [] });
    if (!VISIBLE_RUN_STATUSES.includes((payslip as any)?.run?.status)) {
      throw new NotFoundException('Payslip not available');
    }
    return payslip;
  }

  @Get(':id/pdf-with-password')
  @Permissions('ess:payslip:read')
  @ApiOperation({ summary: 'Payslip PDF protected by password (BR-04: approved runs only)' })
  @ApiQuery({ name: 'password', required: false })
  async getPayslipPdfWithPassword(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('password') password?: string,
  ) {
    const payslip = await this.payslipService.findOne(tenantId, id, { employeeId, permissions: [] });
    if (!VISIBLE_RUN_STATUSES.includes((payslip as any)?.run?.status)) {
      throw new NotFoundException('Payslip not available');
    }
    return this.payslipService.generatePdfWithPassword(tenantId, id, { employeeId, permissions: [] }, password);
  }

  @Post(':id/acknowledge')
  @Permissions('ess:payslip:acknowledge')
  @ApiOperation({ summary: 'Acknowledge payslip' })
  acknowledgePayslip(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.payslipService.acknowledge(tenantId, id, employeeId);
  }
}
