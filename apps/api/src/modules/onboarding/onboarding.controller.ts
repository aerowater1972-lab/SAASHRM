import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { OnboardingService } from './onboarding.service';
import { ImportEmployeeCsvDto, InviteUserDto, SetupShiftDto } from './onboarding.dto';
import { TenantId } from '@common/decorators/tenant.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { Public } from '@common/decorators/public.decorator';

@Controller('api/onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post('import-employees')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('employee:create')
  async importEmployees(
    @TenantId() tenantId: string,
    @Body() dto: { csvContent: string; defaultDepartment?: string; defaultPosition?: string; strict?: boolean },
  ) {
    return await this.onboardingService.importEmployeesFromCsv({
      tenantId,
      csvContent: dto.csvContent,
      defaultDepartment: dto.defaultDepartment,
      defaultPosition: dto.defaultPosition,
      strict: dto.strict,
    });
  }

  @Post('invite-user')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('user:invite')
  async inviteUser(
    @TenantId() tenantId: string,
    @Body() dto: { email: string; role: string },
  ) {
    return await this.onboardingService.inviteUser({
      tenantId,
      email: dto.email,
      role: dto.role,
      invitedBy: 'admin', // TODO: get from JWT
    });
  }

  @Post('setup-shift')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('shift:create')
  async setupShift(
    @TenantId() tenantId: string,
    @Body() dto: { shiftName: string; startTime: string; endTime: string; days: string[]; isDefault?: boolean },
  ) {
    return await this.onboardingService.setupShift({
      tenantId,
      shiftName: dto.shiftName,
      startTime: dto.startTime,
      endTime: dto.endTime,
      days: dto.days,
      isDefault: dto.isDefault,
    });
  }

  @Get('status')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('employee:read')
  async getStatus(@TenantId() tenantId: string) {
    return await this.onboardingService.getOnboardingStatus(tenantId);
  }

  @Post('complete')
  @UseGuards(AuthGuard, PermissionGuard)
  @Permissions('employee:update')
  async complete(@TenantId() tenantId: string) {
    return await this.onboardingService.completeOnboarding(tenantId);
  }
}