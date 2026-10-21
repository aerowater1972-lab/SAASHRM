import { Module } from '@nestjs/common';
import { OffboardingMilestoneController } from './controllers/offboarding-milestone.controller';
import { OffboardingMilestoneService } from './services/offboarding-milestone.service';

@Module({
  controllers: [OffboardingMilestoneController],
  providers: [OffboardingMilestoneService],
  exports: [OffboardingMilestoneService],
})
export class OffboardingMilestonesModule {}
