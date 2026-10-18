import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { AssetDisposalService } from '../services/asset-disposal.service';
import { CreateAssetDisposalDto, AssetDisposalQueryDto } from '../dto/asset-workflows.dto';

@ApiTags('Asset Disposals')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('asset-disposals')
export class AssetDisposalController {
  constructor(private readonly service: AssetDisposalService) {}

  @Post()
  @Permissions('assets:disposal:create')
  @ApiOperation({ summary: 'Ajukan penghapusan / pemutusan aset' })
  create(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateAssetDisposalDto,
  ) {
    return this.service.create(tenantId, employeeId, dto);
  }

  @Get()
  @Permissions('assets:disposal:read')
  @ApiOperation({ summary: 'List penghapusan aset' })
  findAll(@TenantId() tenantId: string, @Query() query: AssetDisposalQueryDto) {
    return this.service.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('assets:disposal:read')
  @ApiOperation({ summary: 'Detail penghapusan aset' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Post(':id/approve')
  @Permissions('assets:disposal:approve')
  @ApiOperation({ summary: 'Setujui penghapusan aset (status → RETIRED)' })
  approve(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.approve(tenantId, id, employeeId);
  }

  @Post(':id/reject')
  @Permissions('assets:disposal:approve')
  @ApiOperation({ summary: 'Tolak penghapusan aset' })
  reject(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.reject(tenantId, id, employeeId);
  }

  @Post(':id/cancel')
  @Permissions('assets:disposal:create')
  @ApiOperation({ summary: 'Batalkan penghapusan aset (PENDING)' })
  cancel(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.cancel(tenantId, id);
  }
}