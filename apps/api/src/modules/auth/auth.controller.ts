import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@common/decorators/public.decorator';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Public()
  async signup(@Body() dto: {
    companyName: string;
    email: string;
    phone?: string;
    employeeCount: string;
    industry: string;
    consent: boolean;
    planCode?: string;
    slug?: string;
    idempotencyKey?: string;
    captchaToken?: string;
  }) {
    return this.authService.signup(dto);
  }

  @Get('verify-email')
  @Public()
  async verifyEmail(@Query('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  @Post('resend-verification')
  @Public()
  async resendVerificationEmail(@Body() dto: { email: string }) {
    return this.authService.resendVerificationEmail(dto.email);
  }

  @Post('set-password')
  @Public()
  async setPassword(@Body() dto: { email: string; password: string }) {
    return this.authService.setPassword(dto.email, dto.password);
  }

  @Get('validate-slug')
  @Public()
  async validateSlug(@Query('slug') slug: string) {
    return this.authService.validateSlug(slug);
  }

  @Get('check-tenant')
  @Public()
  async checkTenant(@Query('tenantId') tenantId: string) {
    return this.authService.checkTenantExists(tenantId);
  }

  @Get('plans')
  @Public()
  async listPlans() {
    return this.authService.listPlans();
  }

  @Post('upgrade')
  async upgrade(@Body() dto: { tenantId: string; planCode: string; billingCycle: 'MONTHLY' | 'ANNUAL' }) {
    return this.authService.upgradeToPaid(dto.tenantId, dto.planCode, dto.billingCycle);
  }
}