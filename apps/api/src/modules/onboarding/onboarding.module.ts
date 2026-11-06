import { Module } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { OnboardingService } from './onboarding.service';
import { OnboardingController } from './onboarding.controller';
import { BillingModule } from '../billing/billing.module';
import { EmployeeModule } from '../employee/employee.module';

@Module({
  imports: [BillingModule, EmployeeModule],
  providers: [OnboardingService],
  controllers: [OnboardingController],
  exports: [OnboardingService],
})
export class OnboardingModule {}