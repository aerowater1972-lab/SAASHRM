import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { PlatformAdminGuard } from '@common/guards/platform-admin.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BillingService } from '../services/billing.service';
import { PdfInvoiceService } from '../services/pdf-invoice.service';
import {
  AssignSubscriptionDto,
  ChangeSubscriptionStatusDto,
  CreateInvoiceDto,
  CreatePlanDto,
  UpdateInvoiceDto,
  UpdatePlanDto,
  BulkUpdateSubscriptionStatusDto,
} from '../dto/billing.dto';

@ApiTags('Platform Billing')
@ApiBearerAuth()
@UseGuards(AuthGuard, PlatformAdminGuard, PermissionGuard)
@Controller('admin/platform/billing')
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    private readonly pdfInvoice: PdfInvoiceService,
  ) {}

  // ---------- PLANS ----------

  @Get('plans')
  @Permissions('platform:plan:read')
  @ApiOperation({ summary: 'Daftar paket langganan' })
  listPlans(@Query('includeInactive') includeInactive?: string) {
    return this.billingService.listPlans(includeInactive === 'true');
  }

  @Post('plans')
  @Permissions('platform:plan:create')
  @ApiOperation({ summary: 'Buat paket langganan baru' })
  createPlan(@Body() dto: CreatePlanDto) {
    return this.billingService.createPlan(dto);
  }

  @Put('plans/:id')
  @Permissions('platform:plan:update')
  @ApiOperation({ summary: 'Ubah paket langganan' })
  updatePlan(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.billingService.updatePlan(id, dto);
  }

  // ---------- SUBSCRIPTIONS ----------

  @Get('subscriptions')
  @Permissions('platform:subscription:read')
  @ApiOperation({ summary: 'Daftar langganan tenant' })
  listSubscriptions(@Query('status') status?: string) {
    return this.billingService.listSubscriptions(status);
  }

  @Get('subscriptions/tenant/:tenantId')
  @Permissions('platform:subscription:read')
  @ApiOperation({ summary: 'Langganan aktif sebuah tenant' })
  getByTenant(@Param('tenantId') tenantId: string) {
    return this.billingService.getSubscriptionByTenant(tenantId);
  }

  @Post('subscriptions/tenant/:tenantId')
  @Permissions('platform:subscription:create')
  @ApiOperation({ summary: 'Pasang/ubah paket langganan tenant' })
  assignSubscription(
    @Param('tenantId') tenantId: string,
    @Body() dto: AssignSubscriptionDto,
  ) {
    return this.billingService.assignSubscription(tenantId, dto);
  }

  @Put('subscriptions/:id/status')
  @Permissions('platform:subscription:update')
  @ApiOperation({ summary: 'Ubah status langganan (suspend/reactivate/cancel)' })
  changeStatus(
    @Param('id') id: string,
    @Body() dto: ChangeSubscriptionStatusDto,
  ) {
    return this.billingService.changeSubscriptionStatus(id, dto);
  }

  @Post('subscriptions/bulk-status')
  @Permissions('platform:subscription:update')
  @ApiOperation({ summary: 'Bulk update status langganan multiple tenant' })
  bulkChangeStatus(@Body() dto: BulkUpdateSubscriptionStatusDto) {
    return this.billingService.bulkChangeSubscriptionStatus(dto);
  }

  // ---------- INVOICES ----------

  @Get('invoices')
  @Permissions('platform:invoice:read')
  @ApiOperation({ summary: 'Daftar invoice' })
  listInvoices(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.billingService.listInvoices(
      tenantId,
      status,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Get('invoices/:id')
  @Permissions('platform:invoice:read')
  @ApiOperation({ summary: 'Detail invoice beserta line item' })
  getInvoice(@Param('id') id: string) {
    return this.billingService.getInvoice(id);
  }

  @Post('invoices')
  @Permissions('platform:invoice:create')
  @ApiOperation({ summary: 'Terbitkan invoice' })
  createInvoice(@Body() dto: CreateInvoiceDto) {
    return this.billingService.createInvoice(dto);
  }

  @Put('invoices/:id')
  @Permissions('platform:invoice:update')
  @ApiOperation({ summary: 'Ubah status invoice' })
  updateInvoice(@Param('id') id: string, @Body() dto: UpdateInvoiceDto) {
    return this.billingService.updateInvoice(id, dto);
  }

  @Get('invoices/:id/pdf')
  @Permissions('platform:invoice:read')
  @ApiOperation({ summary: 'Unduh invoice dalam bentuk PDF' })
  async invoicePdf(@Param('id') id: string, @Res() res: any) {
    const pdf = await this.pdfInvoice.generateInvoicePdf(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${id}.pdf"`,
    });
    res.send(pdf);
  }

  // ---------- USAGE & REVENUE ----------

  @Get('usage/:tenantId')
  @Permissions('platform:usage:read')
  @ApiOperation({ summary: 'Riwayat penggunaan tenant' })
  getUsage(
    @Param('tenantId') tenantId: string,
    @Query('days') days?: string,
  ) {
    return this.billingService.getUsage(tenantId, days ? parseInt(days, 10) : 30);
  }

  @Post('usage/:tenantId/capture')
  @Permissions('platform:usage:update')
  @ApiOperation({ summary: 'Ambil snapshot penggunaan sekarang' })
  captureUsage(@Param('tenantId') tenantId: string) {
    return this.billingService.captureUsage(tenantId);
  }

  @Get('summary')
  @Permissions('platform:billing:read')
  @ApiOperation({ summary: 'Ringkasan revenue (MRR/ARR/outstanding/churn)' })
  summary() {
    return this.billingService.getRevenueSummary();
  }

  @Get('entitlements/:tenantId')
  @Permissions('platform:usage:read')
  @ApiOperation({ summary: 'Entitlement efektif tenant' })
  entitlements(@Param('tenantId') tenantId: string) {
    return this.billingService.getEntitlements(tenantId);
  }

  @Post('lifecycle/run')
  @Permissions('platform:billing:update')
  @ApiOperation({ summary: 'Jalankan lifecycle billing sekarang (idempotent)' })
  runLifecycle() {
    return this.billingService.processBillingLifecycle();
  }
}


