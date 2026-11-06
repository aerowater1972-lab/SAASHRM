import { Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma/prisma.module';
import { EmployeeModule } from '@modules/employee/employee.module';
import { OutsourcingService } from './services/outsourcing.service';
import { OutsourcingController } from './controllers/outsourcing.controller';

@Module({
  imports: [PrismaModule, EmployeeModule],
  controllers: [OutsourcingController],
  providers: [OutsourcingService],
  exports: [OutsourcingService],
})
export class OutsourcingModule {}