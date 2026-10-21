import { Module } from '@nestjs/common';
import { OnboardingTaskController } from './controllers/onboarding-task.controller';
import { OnboardingTaskService } from './services/onboarding-task.service';

@Module({
  controllers: [OnboardingTaskController],
  providers: [OnboardingTaskService],
  exports: [OnboardingTaskService],
})
export class OnboardingTasksModule {}
