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
import { AssetTransferService } from '../services/asset-transfer.service';
import { CreateAssetTransferDto, AssetTransferQueryDto } from '../dto/asset-workflows.dto';

@ApiTags('Asset Transfers')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('asset-transfers')
export class AssetTransferController {
  constructor(private readonly service: AssetTransferService) {}

  @Post()
  @Permissions('assets:transfer:create')
  @ApiOperation({ summary: 'Ajukan mutasi / transfer aset' })
  create(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateAssetTransferDto,
  ) {
    return this.service.create(tenantId, employeeId, dto);
  }

  @Get()
  @Permissions('assets:transfer:read')
  @ApiOperation({ summary: 'List mutasi aset' })
  findAll(@TenantId() tenantId: string, @Query() query: AssetTransferQueryDto) {
    return this.service.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('assets:transfer:read')
  @ApiOperation({ summary: 'Detail mutasi aset' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Post(':id/approve')
  @Permissions('assets:transfer:approve')
  @ApiOperation({ summary: 'Setujui & eksekusi mutasi aset' })
  approve(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.approve(tenantId, id, employeeId);
  }

  @Post(':id/reject')
  @Permissions('assets:transfer:approve')
  @ApiOperation({ summary: 'Tolak mutasi aset' })
  reject(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.reject(tenantId, id, employeeId);
  }

  @Post(':id/cancel')
  @Permissions('assets:transfer:create')
  @ApiOperation({ summary: 'Batalkan mutasi aset (PENDING)' })
  cancel(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.cancel(tenantId, id);
  }
}