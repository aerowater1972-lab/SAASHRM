import { Module } from '@nestjs/common';
import { EmployeeModule } from '@modules/employee/employee.module';
import { AssetController } from './controllers/asset.controller';
import { AssetCanonicalController } from './controllers/asset-canonical.controller';
import { AssetMaintenanceController } from './controllers/asset-maintenance.controller';
import { AssetRequestController } from './controllers/asset-requests.controller';
import { AssetTransferController } from './controllers/asset-transfers.controller';
import { AssetDisposalController } from './controllers/asset-disposals.controller';
import { AssetService } from './services/asset.service';
import { AssetMaintenanceService } from './services/asset-maintenance.service';
import { AssetRequestService } from './services/asset-request.service';
import { AssetTransferService } from './services/asset-transfer.service';
import { AssetDisposalService } from './services/asset-disposal.service';

@Module({
  imports: [EmployeeModule],
  controllers: [
    AssetController,
    AssetCanonicalController,
    AssetMaintenanceController,
    AssetRequestController,
    AssetTransferController,
    AssetDisposalController,
  ],
  providers: [
    AssetService,
    AssetMaintenanceService,
    AssetRequestService,
    AssetTransferService,
    AssetDisposalService,
  ],
  exports: [AssetService, AssetMaintenanceService, AssetRequestService, AssetTransferService, AssetDisposalService],
})
export class AssetModule {}
