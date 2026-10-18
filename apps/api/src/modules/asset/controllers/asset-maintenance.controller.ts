import {
  Controller,
  Get,
  Post,
  Put,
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
import { AssetMaintenanceService } from '../services/asset-maintenance.service';
import { CreateAssetMaintenanceDto, UpdateAssetMaintenanceDto, AssetMaintenanceQueryDto } from '../dto/asset-maintenance.dto';

@ApiTags('Asset Maintenance')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('asset-maintenance')
export class AssetMaintenanceController {
  constructor(private readonly service: AssetMaintenanceService) {}

  @Post()
  @Permissions('assets:maintenance:create')
  @ApiOperation({ summary: 'Buat permintaan pemeliharaan aset' })
  create(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateAssetMaintenanceDto,
  ) {
    return this.service.create(tenantId, employeeId, dto);
  }

  @Get()
  @Permissions('assets:maintenance:read')
  @ApiOperation({ summary: 'List permintaan pemeliharaan aset' })
  findAll(
    @TenantId() tenantId: string,
    @Query() query: AssetMaintenanceQueryDto,
  ) {
    return this.service.findAll(tenantId, query);
  }

  @Get(':id')
  @Permissions('assets:maintenance:read')
  @ApiOperation({ summary: 'Detail permintaan pemeliharaan aset' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Put(':id')
  @Permissions('assets:maintenance:update')
  @ApiOperation({ summary: 'Update permintaan pemeliharaan aset' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAssetMaintenanceDto,
  ) {
    return this.service.update(tenantId, id, dto);
  }

  @Post(':id/approve')
  @Permissions('assets:maintenance:approve')
  @ApiOperation({ summary: 'Setujui permintaan pemeliharaan aset' })
  approve(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.service.approve(tenantId, id, employeeId);
  }

  @Delete(':id')
  @Permissions('assets:maintenance:delete')
  @ApiOperation({ summary: 'Hapus permintaan pemeliharaan aset' })
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.remove(tenantId, id);
  }
}