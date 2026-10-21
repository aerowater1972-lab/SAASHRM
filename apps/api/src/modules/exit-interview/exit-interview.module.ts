import { Module } from '@nestjs/common';
import { ExitInterviewController } from './controllers/exit-interview.controller';
import { ExitInterviewService } from './services/exit-interview.service';

@Module({
  controllers: [ExitInterviewController],
  providers: [ExitInterviewService],
  exports: [ExitInterviewService],
})
export class ExitInterviewModule {}
