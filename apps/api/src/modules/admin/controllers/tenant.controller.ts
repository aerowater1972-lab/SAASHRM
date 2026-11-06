import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TenantService } from '../services/tenant.service';
import { CreateTenantDto } from '../dto/create-tenant.dto';
import { UpdateTenantDto, BulkUpdateTenantDto } from '../dto/update-tenant.dto';
import { CreateEntityDto } from '../dto/create-entity.dto';
import { AuthGuard } from '@common/guards/auth.guard';
import { PlatformAdminGuard } from '@common/guards/platform-admin.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { Public } from '@common/decorators/public.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';

@ApiTags('Platform - Tenants')
@ApiBearerAuth()
@UseGuards(AuthGuard, PlatformAdminGuard, PermissionGuard)
@Controller('admin/tenants')
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  @Post()
  @Permissions('platform:tenant:create')
  @ApiOperation({ summary: 'Provision a new tenant (onboarding)' })
  create(@Body() dto: CreateTenantDto, @CurrentUser('sub') actorId: string) {
    return this.tenantService.create(dto, actorId);
  }

  @Get('public/list')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Public tenant list for login dropdown (id + name only)' })
  listPublic() {
    return this.tenantService.listPublic();
  }

  @Get()
  @Permissions('platform:tenant:read')
  @ApiOperation({ summary: 'List tenants with pagination and filters' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.tenantService.findAll({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 25,
      search,
      status,
    });
  }

  @Get(':id')
  @Permissions('platform:tenant:read')
  @ApiOperation({ summary: 'Get tenant detail' })
  findById(@Param('id') id: string) {
    return this.tenantService.findById(id);
  }

  @Put(':id/domain')
  @Permissions('platform:tenant:update')
  @ApiOperation({ summary: 'Set custom domain untuk tenant' })
  setDomain(
    @Param('id') id: string,
    @Body('domain') domain: string | null,
  ) {
    return this.tenantService.updateDomain(id, domain);
  }

  @Post(':id/domain/verify')
  @Permissions('platform:tenant:update')
  @ApiOperation({ summary: 'Tandai custom domain terverifikasi' })
  verifyDomain(
    @Param('id') id: string,
    @Body('verified') verified: boolean,
  ) {
    return this.tenantService.verifyDomain(id, verified === true);
  }

  @Put(':id')
  @Permissions('platform:tenant:update')
  @ApiOperation({ summary: 'Update tenant' })
  update(@Param('id') id: string, @Body() dto: UpdateTenantDto) {
    return this.tenantService.update(id, dto);
  }

  @Post(':id/suspend')
  @Permissions('platform:tenant:update')
  @ApiOperation({ summary: 'Suspend tenant access with a reason' })
  suspend(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.tenantService.suspend(id, reason, actorId);
  }

  @Post(':id/reactivate')
  @Permissions('platform:tenant:update')
  @ApiOperation({ summary: 'Reactivate tenant access' })
  reactivate(@Param('id') id: string, @CurrentUser('sub') actorId: string) {
    return this.tenantService.reactivate(id, actorId);
  }

  @Post('bulk-status')
  @Permissions('platform:tenant:update')
  @ApiOperation({ summary: 'Bulk change tenant status/package/parent' })
  bulkChangeStatus(@Body() dto: BulkUpdateTenantDto) {
    return this.tenantService.bulkChangeTenant(dto);
  }

  @Delete(':id')
  @Permissions('platform:tenant:delete')
  @ApiOperation({ summary: 'Soft-delete a tenant' })
  remove(@Param('id') id: string, @CurrentUser('sub') actorId: string) {
    return this.tenantService.remove(id, actorId);
  }

  @Post(':id/restore')
  @Permissions('platform:tenant:delete')
  @ApiOperation({ summary: 'Restore a soft-deleted tenant' })
  restore(@Param('id') id: string, @CurrentUser('sub') actorId: string) {
    return this.tenantService.restore(id, actorId);
  }

  @Post(':id/entities')
  @Permissions('platform:entity:create')
  @ApiOperation({ summary: 'Create entity under tenant' })
  createEntity(@Param('id') tenantId: string, @Body() dto: CreateEntityDto) {
    return this.tenantService.createEntity(tenantId, dto);
  }

  @Get(':id/entities')
  @Permissions('platform:entity:read')
  @ApiOperation({ summary: 'List entities for tenant' })
  listEntities(@Param('id') tenantId: string) {
    return this.tenantService.listEntities(tenantId);
  }

  @Get(':id/hierarchy')
  @Permissions('platform:tenant:read')
  @ApiOperation({ summary: 'Get tenant company hierarchy tree' })
  getHierarchy(@Param('id') id: string) {
    return this.tenantService.getHierarchy(id);
  }

  @Get(':id/descendants')
  @Permissions('platform:tenant:read')
  @ApiOperation({ summary: 'Get all descendant tenants (flattened)' })
  getDescendants(@Param('id') id: string) {
    return this.tenantService.getDescendants(id);
  }
}
