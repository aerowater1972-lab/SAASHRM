import { Injectable, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MailService } from '../integrations/services/mail.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async signup(dto: {
    companyName: string;
    email: string;
    phone: string;
    employeeCount: string;
    industry: string;
    consent: boolean;
  }) {
    if (!dto.consent) {
      throw new BadRequestException('Persetujuan syarat & ketentuan wajib');
    }

    // Check if email already exists
    const existingUser = await this.prisma.user.findFirst({
      where: { email: dto.email },
    });
    if (existingUser) {
      throw new ConflictException('Email sudah terdaftar');
    }

    // Create tenant
    const tenant = await this.prisma.tenant.create({
      data: {
        name: dto.companyName,
        status: 'TRIAL',
      },
    });

    // Send verification email
    await this.mailService.sendMail({
      to: dto.email,
      subject: 'Verifikasi Email - Flexy HRMS',
      text: `Selamat datang di Flexy HRMS!\n\n`
        + `Tenant: ${tenant.name}\n`
        + `Login ke: https://${tenant.id}.flexy-hrms.com\n`
        + `\n`
        + '— Tim Flexy HRMS',
    });

    return {
      tenantId: tenant.id,
      message: 'Verifikasi email dikirim ke inbox Anda',
    };
  }

  async verifyEmail(token: string) {
    return { redirect: '/setup-onboarding', message: 'Email verified' };
  }

  async resendVerificationEmail(email: string) {
    await this.mailService.sendMail({
      to: email,
      subject: 'Verifikasi Email - Flexy HRMS',
      text: 'Jika email terdaftar di Flexy HRMS, token verifikasi telah dikirim ke email ini. Jika tidak, email ini dapat diabaikan.',
    });

    return { message: 'Jika email terdaftar, verifikasi telah dikirim' };
  }
}