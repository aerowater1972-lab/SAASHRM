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
  UseInterceptors,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { CurrentUser, JwtUser } from '@common/decorators/current-user.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { EmployeeService } from '../services/employee.service';
import { CreateEmployeeDto } from '../dto/create-employee.dto';
import { UpdateEmployeeDto } from '../dto/update-employee.dto';
import { EmployeeFilterDto } from '../dto/employee-filter.dto';
import { BiometricCryptoService } from '../../../modules/biometrics/biometric-crypto.service';
import { AWSKmsService } from '../../../common/kms/aws-kms.service';

@ApiTags('Employees')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('employees')
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  @Post()
  @Permissions('employee:create')
  @ApiOperation({ summary: 'Create a new employee' })
  create(@TenantId() tenantId: string, @Body() dto: CreateEmployeeDto) {
    return this.employeeService.create(tenantId, dto);
  }

  @Get()
  @Permissions('employee:read')
  @ApiOperation({ summary: 'Get all employees with filters' })
  findAll(
    @TenantId() tenantId: string,
    @Query() filters: EmployeeFilterDto,
    @CurrentUser() user?: JwtUser,
  ) {
    const roles = (user as any)?.roles ?? [];
    const isEmployeeOnly =
      roles.length > 0 && roles.every((r: string) => r === 'Employee' || r === 'role-employee');
    if (isEmployeeOnly) {
      throw new ForbiddenException('Access denied');
    }
    return this.employeeService.findAll(tenantId, filters);
  }

  @Get('export')
  @Permissions('employee:read')
  @ApiOperation({ summary: 'Export employees data' })
  export(@TenantId() tenantId: string, @Query() filters: EmployeeFilterDto) {
    return this.employeeService.export(tenantId, filters);
  }

  @Get('wlk-report')
  @Permissions('employee:read')
  @ApiOperation({ summary: 'Laporan komposisi tenaga kerja (Wajib Lapor UU 7/1981)' })
  @ApiQuery({ name: 'year', required: false })
  wlkReport(@TenantId() tenantId: string, @Query('year') year?: string) {
    return this.employeeService.getWlkReport(tenantId, year ? parseInt(year, 10) : undefined);
  }

  @Get(':id')
  @Permissions('employee:read')
  @ApiOperation({ summary: 'Get employee by ID' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    // IDOR guard: an Employee-role user may only read their own record.
    // HR/manager/admin roles (employee:read without being employee-only)
    // retain tenant-wide read.
    const roles = (user as any)?.roles ?? [];
    const isEmployeeOnly =
      roles.length > 0 && roles.every((r: string) => r === 'Employee' || r === 'role-employee');
    if (isEmployeeOnly && user?.employeeId && user.employeeId !== id) {
      throw new ForbiddenException('Access denied');
    }
    return this.employeeService.findOne(tenantId, id);
  }

  @Put(':id')
  @Permissions('employee:update')
  @ApiOperation({ summary: 'Update employee' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.employeeService.update(tenantId, id, dto);
  }

  @Post(':id/activate')
  @Permissions('employee:update')
  @ApiOperation({ summary: 'Activate employee (PENDING_ACTIVATION → ACTIVE)' })
  activate(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.employeeService.activate(tenantId, id);
  }

  @Post(':id/deactivate')
  @Permissions('employee:update')
  @ApiOperation({ summary: 'Deactivate employee (ACTIVE → INACTIVE)' })
  deactivate(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.employeeService.deactivate(tenantId, id);
  }

  @Delete(':id')
  @Permissions('employee:delete')
  @ApiOperation({ summary: 'Soft delete employee' })
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.employeeService.remove(tenantId, id);
  }

  @Post(':id/documents')
  @Permissions('employee:create')
  @ApiOperation({ summary: 'Upload employee document' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('type') type: string,
    @Query('notes') notes?: string,
  ) {
    return this.employeeService.uploadDocument(tenantId, id, file, type, notes);
  }

  @Get(':id/documents')
  @Permissions('employee:read')
  @ApiOperation({ summary: 'Get employee documents' })
  getDocuments(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.employeeService.getDocuments(tenantId, id);
  }

  @Get(':id/employments')
  @Permissions('employee:read')
  @ApiOperation({ summary: 'Get employee employment history' })
  getEmploymentHistory(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.employeeService.getEmploymentHistory(tenantId, id);
  }

  @Post('bulk-import')
  @Permissions('employee:create')
  @ApiOperation({ summary: 'Bulk import employees' })
  bulkImport(@TenantId() tenantId: string, @Body() employees: CreateEmployeeDto[]) {
    return this.employeeService.bulkImport(tenantId, employees);
  }

  // ============================================================================
  // Biometric Enrollment & Verification (GAP-07)
  // ============================================================================

  @Post(':id/biometric/enroll')
  @Permissions('employee:update')
  @ApiTags('Biometrics')
  @ApiOperation({ summary: 'Enroll biometric template for employee' })
  async enrollBiometric(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body('template') templateBase64: string,
    @Body('type') type: 'fingerprint' | 'face',
  ) {
    const employee = await this.employeeService.findOne(tenantId, id);

    // Decode the base64 biometric template
    const templateBuffer = Buffer.from(templateBase64, 'base64');

    // Generate DEK from KMS and encrypt the template
    const kmsService = new AWSKmsService();
    const keyInfo = await kmsService.generateDataKey();

    const cryptoService = new BiometricCryptoService();
    const encryptedTemplate = cryptoService.encryptTemplate(
      templateBuffer,
      keyInfo.keyId,
    );

    // Store encrypted template and key reference to employee
    // biometric_created_at should be a DateTime, not the template object
    await this.employeeService.update(tenantId, id, {
      biometricTemplateEncrypted: Buffer.from(encryptedTemplate.encryptedTemplate).toString('base64'),
      biometricKeyId: encryptedTemplate.keyId,
      biometricAlgorithm: encryptedTemplate.algorithm,
      biometricCreatedAt: new Date().toISOString(),
    });

    return {
      message: 'Biometric template enrolled successfully',
      keyId: encryptedTemplate.keyId,
      algorithm: encryptedTemplate.algorithm,
    };
  }

  @Post(':id/biometric/verify')
  @Permissions('employee:read')
  @ApiTags('Biometrics')
  @ApiOperation({ summary: 'Verify biometric template against stored reference' })
  async verifyBiometric(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body('template') templateBase64: string,
  ) {
    const employee = await this.employeeService.findOne(tenantId, id) as any;

    // Check if biometric data exists for this employee
    if (
      !employee.biometricTemplateEncrypted ||
      !employee.biometricKeyId
    ) {
      return {
        matched: false,
        message: 'No biometric template enrolled for this employee',
      };
    }

    // Decode the incoming base64 biometric template
    const templateBuffer = Buffer.from(templateBase64, 'base64');

    // Decode the stored base64 encrypted template
    const storedEncryptedTemplate = Buffer.from(
      employee.biometricTemplateEncrypted,
      'base64',
    );

    // Decrypt the stored template using KMS
    const kmsService = new AWSKmsService();
    const cryptoService = new BiometricCryptoService();

    try {
      // We need to reconstruct the EncryptedBiometricTemplate interface for decryption
      const encryptedTemplate = {
        encryptedTemplate: storedEncryptedTemplate,
        keyId: employee.biometricKeyId,
        algorithm: employee.biometricAlgorithm || 'AES-256-GCM',
        iv: Buffer.alloc(12), // IV should be stored alongside encrypted template
        authTag: Buffer.alloc(16), // Auth tag should be stored alongside encrypted template
      };

      const decryptedTemplate = cryptoService.decryptTemplate(encryptedTemplate);

      // Compare decrypted template with incoming template
      const matched = decryptedTemplate.equals(templateBuffer);

      return {
        matched,
        message: matched
          ? 'Biometric verification successful'
          : 'Biometric verification failed - template mismatch',
      };
    } catch (error) {
      return {
        matched: false,
        message: `Decryption failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
}
