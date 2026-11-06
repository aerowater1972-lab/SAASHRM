import {
  Controller,
  Post,
  Body,
  Get,
  Query,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Public()
  async signup(@Body() dto: {
    companyName: string;
    email: string;
    phone: string;
    employeeCount: string;
    industry: string;
    consent: boolean;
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
}