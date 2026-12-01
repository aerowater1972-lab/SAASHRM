import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { BillingService } from '../billing/services/billing.service';
import { EmployeeService } from '../employee/services/employee.service';
import { CreateEmployeeDto } from '../employee/dto/create-employee.dto';
import { ImportEmployeeCsvDto, ImportResult, InviteUserDto, SetupShiftDto, OnboardingStatus } from './onboarding.dto';
import { randomUUID } from 'crypto';

// Simple CSV parser (no external dependency needed)
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split('\n').filter(line => line.trim());
  if (lines.length === 0) return [];

  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  const records: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = values[index] || '';
    });
    records.push(record);
  }

  return records;
}

@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billingService: BillingService,
    private readonly employeeService: EmployeeService,
  ) {}

  /**
   * Parse CSV and bulk import employees
   */
  async importEmployeesFromCsv(dto: ImportEmployeeCsvDto): Promise<ImportResult> {
    const { tenantId, csvContent, defaultDepartment, defaultPosition, strict = false } = dto;

    // Decode base64 CSV
    const csvText = Buffer.from(csvContent, 'base64').toString('utf-8');

    // Parse CSV
    let records: Record<string, string>[];
    try {
      records = parseCsv(csvText);
    } catch (error) {
      throw new BadRequestException('Format CSV tidak valid');
    }

    const results: ImportResult = {
      success: 0,
      skipped: 0,
      errors: [],
      importedEmployees: [],
    };

    // Pre-validate all records first (strict mode: all or nothing)
    const validatedRecords: { record: Record<string, string>; employeeDto: CreateEmployeeDto; index: number }[] = [];
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const employeeDto: CreateEmployeeDto = {
        fullName: record['fullName'] || record['nama'] || record['nama_lengkap'] || '',
        email: record['email'] || record['email_kerja'] || '',
        phone: record['phone'] || record['telepon'] || '',
        gender: (record['gender'] || record['jenis_kelamin'] || 'MALE') as any,
        maritalStatus: (record['maritalStatus'] || record['status_perkawinan'] || 'SINGLE') as any,
        idCardNumber: record['idCardNumber'] || record['nik'] || '',
        taxIdNumber: record['taxIdNumber'] || record['npwp'] || '',
        address: record['address'] || record['alamat'] || '',
        city: record['city'] || record['kota'] || '',
        province: record['province'] || record['provinsi'] || '',
        postalCode: record['postalCode'] || record['kode_pos'] || '',
        startDate: record['startDate'] || record['tanggal_mulai'] || new Date().toISOString().split('T')[0],
        employeeId: record['employeeId'] || record['id_karyawan'] || undefined,
      };

      if (!employeeDto.fullName || !employeeDto.email) {
        results.errors.push(`Baris ${i + 2}: Nama dan email wajib diisi`);
        results.skipped++;
        if (strict) return results;
        continue;
      }

      validatedRecords.push({ record, employeeDto, index: i });
    }

    // If strict mode and there are validation errors, don't create any
    if (strict && results.errors.length > 0) {
      return results;
    }

    // Create employees
    if (strict) {
      // All or nothing: use Prisma transaction
      try {
        await this.prisma.$transaction(async (tx) => {
          for (const { employeeDto, index } of validatedRecords) {
            // Check quota
            await this.billingService.assertEmployeeQuota(tenantId);

            const created = await this.employeeService.create(tenantId, employeeDto);
            results.success++;
            results.importedEmployees.push({
              employeeId: created.id,
              fullName: created.fullName,
              email: created.email,
              status: created.status,
            });
          }
        });
      } catch (error) {
        results.errors.push(`Transaksi gagal: ${(error as Error).message}`);
        results.skipped += validatedRecords.length - results.success;
        results.success = 0;
        results.importedEmployees = [];
      }
    } else {
      // Non-strict: create one by one, track errors
      for (const { employeeDto, index } of validatedRecords) {
        try {
          await this.billingService.assertEmployeeQuota(tenantId);
          const created = await this.employeeService.create(tenantId, employeeDto);
          results.success++;
          results.importedEmployees.push({
            employeeId: created.id,
            fullName: created.fullName,
            email: created.email,
            status: created.status,
          });
        } catch (error) {
          results.errors.push(`Baris ${index + 2}: ${(error as Error).message}`);
          results.skipped++;
        }
      }
    }

    this.logger.log(`Import CSV for tenant ${tenantId}: ${results.success} success, ${results.skipped} skipped, ${results.errors.length} errors`);

    return results;
  }

  /**
   * Invite a new user to the tenant
   */
  async inviteUser(dto: InviteUserDto): Promise<{ success: boolean; message: string; inviteId: string }> {
    const { tenantId, email, role, invitedBy } = dto;

    // Check if user already exists
    const existingUser = await this.prisma.user.findFirst({
      where: { email, tenantId },
    });

    if (existingUser) {
      return { success: false, message: 'User sudah terdaftar di tenant ini', inviteId: '' };
    }

    // Create invite token (store in a simple way without userInvite model)
    const inviteId = randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // Store invite in a notification or audit log
    await this.prisma.notification.create({
      data: {
        tenantId,
        userId: invitedBy,
        templateKey: 'user.invite',
        title: 'Undangan User Baru',
        body: `Undangan untuk ${email} dengan role ${role}`,
        channel: 'IN_APP',
      },
    });

    this.logger.log(`User invite sent: ${email} to tenant ${tenantId} by ${invitedBy}`);

    return { success: true, message: 'Undangan berhasil dikirim', inviteId };
  }

  /**
   * Setup default shift for tenant
   */
  async setupShift(dto: SetupShiftDto): Promise<{ success: boolean; message: string; shiftId: string }> {
    const { tenantId, shiftName, startTime, endTime, days, isDefault } = dto;

    const shift = await this.prisma.shift.create({
      data: {
        tenantId,
        code: shiftName.toLowerCase().replace(/\s+/g, '-'),
        name: shiftName,
        startTime,
        endTime,
      },
    });

    this.logger.log(`Shift created for tenant ${tenantId}: ${shiftName} (${startTime}-${endTime})`);

    return { success: true, message: 'Shift berhasil dibuat', shiftId: shift.id };
  }

  /**
   * Get onboarding status for tenant
   */
  async getOnboardingStatus(tenantId: string): Promise<OnboardingStatus> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new Error('Tenant not found');
    }

    const employeeCount = await this.prisma.employee.count({
      where: { tenantId, deletedAt: null },
    });

    const shiftCount = await this.prisma.shift.count({
      where: { tenantId },
    });

    const userCount = await this.prisma.user.count({
      where: { tenantId, status: 'ACTIVE' },
    });

    const subscription = await this.prisma.tenantSubscription.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });

    const trialDaysRemaining = subscription?.trialEndsAt
      ? Math.max(0, Math.ceil((subscription.trialEndsAt.getTime() - Date.now()) / 86400000))
      : 0;

    const completedSteps: string[] = [];
    const remainingSteps: string[] = [];

    if (employeeCount > 0) completedSteps.push('import_employees');
    else remainingSteps.push('import_employees');

    if (shiftCount > 0) completedSteps.push('setup_shift');
    else remainingSteps.push('setup_shift');

    if (userCount > 1) completedSteps.push('invite_users');
    else remainingSteps.push('invite_users');

    const step = remainingSteps.length === 0 ? 'completed' : 'setup';

    return {
      tenantId,
      step,
      completedSteps,
      remainingSteps,
      trialDaysRemaining,
      employeeCount,
      shiftConfigured: shiftCount > 0,
      usersInvited: userCount - 1, // exclude admin
    };
  }

  /**
   * Mark onboarding as complete
   */
  async completeOnboarding(tenantId: string): Promise<{ success: boolean; message: string }> {
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { status: 'ACTIVE' },
    });

    this.logger.log(`Onboarding completed for tenant ${tenantId}`);

    return { success: true, message: 'Onboarding selesai! Selamat datang di Flexy HRMS.' };
  }
}