import {
  Controller,
  Get,
  Post,
  Delete,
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
import { AssetRequestService } from '../services/asset-request.service';
import {
  CreateAssetRequestDto,
  FulfillAssetRequestDto,
  AssetRequestQueryDto,
} from '../dto/asset-workflows.dto';

@ApiTags('Asset Requests')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('asset-requests')
export class AssetRequestController {
  constructor(private readonly service: AssetRequestService) {}

  @Post()
  @Permissions('assets:request:create')
  @ApiOperation({ summary: 'Ajukan permintaan aset baru' })
  create(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateAssetRequestDto,
  ) {
    return this.service.create(tenantId, employeeId, dto);
  }

  @Get()
  @Permissions('assets:request:read')
  @ApiOperation({ summary: 'List permintaan aset' })
  findAll(@TenantId() tenantId: string, @Query() query: AssetRequestQueryDto) {
    return this.service.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('assets:request:read')
  @ApiOperation({ summary: 'Detail permintaan aset' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Post(':id/approve')
  @Permissions('assets:request:approve')
  @ApiOperation({ summary: 'Setujui permintaan aset' })
  approve(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.approve(tenantId, id, employeeId);
  }

  @Post(':id/reject')
  @Permissions('assets:request:approve')
  @ApiOperation({ summary: 'Tolak permintaan aset' })
  reject(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.reject(tenantId, id, employeeId);
  }

  @Post(':id/fulfill')
  @Permissions('assets:request:approve')
  @ApiOperation({ summary: 'Penuhi permintaan aset dengan mengalokasikan aset tersedia' })
  fulfill(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: FulfillAssetRequestDto,
  ) {
    return this.service.fulfill(tenantId, id, employeeId, dto);
  }

  @Post(':id/cancel')
  @Permissions('assets:request:create')
  @ApiOperation({ summary: 'Batalkan permintaan aset (PENDING)' })
  cancel(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.cancel(tenantId, id);
  }

  @Delete(':id')
  @Permissions('assets:request:delete')
  @ApiOperation({ summary: 'Hapus permintaan aset' })
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.remove(tenantId, id);
  }
}