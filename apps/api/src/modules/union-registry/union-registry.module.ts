import { Module } from '@nestjs/common';
import { UnionRegistryController } from './controllers/union-registry.controller';
import { UnionRegistryService } from './services/union-registry.service';
import { SharedModule } from '@modules/shared/shared.module';

@Module({
  imports: [SharedModule],
  controllers: [UnionRegistryController],
  providers: [UnionRegistryService],
  exports: [UnionRegistryService],
})
export class UnionRegistryModule {}