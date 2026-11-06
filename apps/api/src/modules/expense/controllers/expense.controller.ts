import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  UploadedFile,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser, JwtUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ExpenseService } from '../services/expense.service';
import { FileUploadService } from '../services/file-upload.service';
import { CreateExpenseClaimDto } from '../dto/create-expense-claim.dto';
import { CreateExpenseItemDto } from '../dto/create-expense-item.dto';
import { ExpenseFilterDto } from '../dto/expense-filter.dto';
import {
  CreateExpensePolicyDto,
  UpdateExpensePolicyDto,
  SimulateExpensePolicyDto,
} from '../dto/expense-policy.dto';

@ApiTags('Expense Claims')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('expense')
export class ExpenseController {
  constructor(
    private readonly expenseService: ExpenseService,
    private readonly fileUploadService: FileUploadService,
  ) {}

  private viewerOf(user?: JwtUser) {
    return { employeeId: user?.employeeId ?? null, permissions: user?.permissions ?? [] };
  }

  @Post('claims')
  @Permissions('expense-claims:create')
  @ApiOperation({ summary: 'Create expense claim with optional items' })
  create(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateExpenseClaimDto,
  ) {
    return this.expenseService.create(tenantId, employeeId, dto);
  }

  @Get('claims')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Get expense claims with filters' })
  findAll(
    @TenantId() tenantId: string,
    @Query() filters: ExpenseFilterDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.findAll(tenantId, filters, this.viewerOf(user));
  }

  @Get('claims/:id')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Get expense claim by ID' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser() user?: JwtUser) {
    return this.expenseService.findOne(tenantId, id, this.viewerOf(user));
  }

  @Put('claims/:id')
  @Permissions('expense-claims:update')
  @ApiOperation({ summary: 'Update draft expense claim (add/update items)' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateExpenseClaimDto>,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.update(tenantId, id, dto, this.viewerOf(user));
  }

  @Post('claims/:id/submit')
  @HttpCode(200)
  @Permissions('expense-claims:update')
  @ApiOperation({ summary: 'Submit draft claim for approval' })
  submit(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.submit(tenantId, id, this.viewerOf(user));
  }

  @Put('claims/:id/approve')
  @Permissions('expense-claims:approve')
  @ApiOperation({ summary: 'Approve expense claim' })
  @ApiQuery({ name: 'notes', required: false })
  approve(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') approverId: string,
    @Query('notes') notes?: string,
  ) {
    return this.expenseService.approve(tenantId, id, approverId, notes);
  }

  @Put('claims/:id/reject')
  @Permissions('expense-claims:approve')
  @ApiOperation({ summary: 'Reject expense claim with reason' })
  @ApiQuery({ name: 'reason', required: true })
  reject(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') approverId: string,
    @Query('reason') reason: string,
  ) {
    return this.expenseService.reject(tenantId, id, approverId, reason);
  }

  @Post('claims/:id/pay')
  @HttpCode(200)
  @Permissions('expense-claims:pay')
  @ApiOperation({ summary: 'Mark expense claim as paid with transfer / bank detail' })
  pay(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() paymentData: { paymentMethod?: string; paymentReference?: string; transferToBank?: string; depositorName?: string; transferDate?: string },
  ) {
    return this.expenseService.pay(tenantId, id, paymentData);
  }

  @Get('claims/:id/items')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Get all items for a claim' })
  getItems(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.getItems(tenantId, id, this.viewerOf(user));
  }

  @Post('claims/:id/items')
  @Permissions('expense-claims:update')
  @ApiOperation({ summary: 'Add item to a draft claim' })
  addItem(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: CreateExpenseItemDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.addItem(tenantId, id, dto, this.viewerOf(user));
  }

  // ---- Bukti (receipt) attachment ----

  @Post('claims/:id/receipts')
  @Permissions('expense-claims:update')
  @ApiOperation({ summary: 'Mark receipt attachment for a claim' })
  uploadReceipt(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() payload: { fileName: string; fileType: string; fileSize: number; fileUrl: string; uploadedBy?: string | null },
  ) {
    return this.expenseService.createReceiptAttachment(id, payload);
  }

  @Post('files/upload')
  @Permissions('expense-claims:create', 'expense-claims:update')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
        if (!allowed.includes(file.mimetype)) {
          return cb(new Error('Unsupported file type'), false);
        }
        cb(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a file and get a public URL' })
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
  ) {
    const url = await this.fileUploadService.upload(file);
    return { fileUrl: url };
  }

  @Get('claims/:id/receipts')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'List receipt attachments for a claim' })
  listReceipts(
    @TenantId() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.expenseService.getReceipts(tenantId, id);
  }

  // ---- Pembayaran (bank transfer / voucher) ----

  @Get('claims/:id/payment')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Get payment / transfer detail for a claim' })
  getPayment(
    @TenantId() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.expenseService.getPayment(tenantId, id);
  }

  @Put('claims/:id/payment')
  @Permissions('expense-claims:update')
  @ApiOperation({ summary: 'Update payment / transfer detail for a draft claim' })
  updatePayment(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() data: { paymentMethod?: string; paymentReference?: string; transferToBank?: string; depositorName?: string; transferDate?: string },
  ) {
    return this.expenseService.updatePayment(tenantId, id, data);
  }

  // ---- Kebijakan plafon (admin) ----

  @Get('policies')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'List expense policies (dengan item plafon & cakupan)' })
  listPolicies(
    @TenantId() tenantId: string,
    @Query() query: { isActive?: boolean },
  ) {
    return this.expenseService.listPolicies(tenantId, query?.isActive);
  }

  @Post('policies')
  @Permissions('expense-claims:manage')
  @ApiOperation({ summary: 'Create expense policy with item limits, scoping & periode' })
  createPolicy(
    @TenantId() tenantId: string,
    @Body() dto: CreateExpensePolicyDto,
  ) {
    return this.expenseService.createPolicy(tenantId, dto);
  }

  @Put('policies/:id')
  @Permissions('expense-claims:manage')
  @ApiOperation({ summary: 'Update expense policy (nama, cakupan, periode, item plafon)' })
  updatePolicy(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateExpensePolicyDto,
  ) {
    return this.expenseService.updatePolicy(tenantId, id, dto);
  }

  @Post('policies/:id/toggle')
  @HttpCode(200)
  @Permissions('expense-claims:manage')
  @ApiOperation({ summary: 'Aktifkan/nonaktifkan expense policy' })
  togglePolicy(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.expenseService.togglePolicy(tenantId, id);
  }

  @Post('policies/simulate')
  @HttpCode(200)
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Simulasi reimbursement: cek plafon & saldo sebelum mengajukan' })
  simulate(
    @TenantId() tenantId: string,
    @Body() dto: SimulateExpensePolicyDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.simulate(tenantId, dto, this.viewerOf(user));
  }

  // ---- Saldo plafon (ESS karyawan) ----

  @Get('balance')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Saldo plafon reimbursement per kategori (default: pemilik token)' })
  balance(
    @TenantId() tenantId: string,
    @CurrentUser() user: JwtUser,
    @Query('employeeId') employeeId?: string,
  ) {
    const target = employeeId ?? user?.employeeId ?? null;
    return this.expenseService.getBalance(tenantId, target as string);
  }

  // ---- Laporan ringkas (monitoring HR/Finance per unit bisnis) ----

  @Get('reports/summary')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Ringkasan reimbursement: status, kategori, divisi' })
  reportSummary(
    @TenantId() tenantId: string,
    @Query() filters: ExpenseFilterDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.getReportSummary(tenantId, filters, this.viewerOf(user));
  }

  @Get('reports/export.csv')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Ekspor daftar klaim reimbursement ke CSV' })
  async reportExportCsv(
    @TenantId() tenantId: string,
    @Query() filters: ExpenseFilterDto,
    @CurrentUser() user: JwtUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.expenseService.exportClaimsCsv(tenantId, filters, this.viewerOf(user));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="reimbursement-report-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return csv;
  }

  // ---- Riwayat, progres approval & pembatalan ----

  @Get('claims/:id/history')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Riwayat audit trail klaim (submit/approve/reject/pay/cancel)' })
  getHistory(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.getHistory(tenantId, id, this.viewerOf(user));
  }

  @Get('claims/:id/approval')
  @Permissions('expense-claims:read')
  @ApiOperation({ summary: 'Progres persetujuan berjenjang klaim' })
  getApproval(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.getApprovalProgress(tenantId, id, this.viewerOf(user));
  }

  @Post('claims/:id/cancel')
  @HttpCode(200)
  @Permissions('expense-claims:update')
  @ApiOperation({ summary: 'Batalkan klaim DRAFT/PENDING milik sendiri' })
  cancel(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() body: { reason?: string },
    @CurrentUser() user?: JwtUser,
  ) {
    return this.expenseService.cancel(tenantId, id, this.viewerOf(user), body?.reason);
  }
}
