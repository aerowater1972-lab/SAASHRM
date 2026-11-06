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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { UnionRegistryService } from '../services/union-registry.service';
import {
  CreateUnionRegistryDto,
  UpdateUnionRegistryDto,
  CreateUnionOfficerDto,
  UpdateUnionOfficerDto,
  CreateUnionMemberDto,
  UpdateUnionMemberDto,
} from '../dto/union-registry.dto';
import { UnionStatus } from '@prisma/client';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';

@ApiTags('Admin - Union Registry')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('admin/union-registry')
export class UnionRegistryController {
  constructor(private readonly service: UnionRegistryService) {}

  // ========================================================================
  // Union Registry
  // ========================================================================

  @Get()
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Daftar serikat pekerja' })
  @ApiQuery({ name: 'status', enum: ['ACTIVE', 'EXPIRED', 'SUSPENDED', 'DISSOLVED'], required: false })
  @ApiQuery({ name: 'search', required: false })
  findAll(
    @TenantId() tenantId: string,
    @Query('status') status?: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'DISSOLVED',
    @Query('search') search?: string,
  ) {
    return this.service.findAllRegistries(tenantId, { status: status as any, search });
  }

  @Get('stats')
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Statistik serikat pekerja' })
  getStats(@TenantId() tenantId: string) {
    return this.service.getStats(tenantId);
  }

  @Get('expiring')
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Cek registrasi yang akan expired' })
  @ApiQuery({ name: 'days', required: false, description: 'Hari ke depan (default 30)' })
  checkExpiring(@TenantId() tenantId: string, @Query('days') days?: string) {
    return this.service.checkRegistrationsExpiring(tenantId, days ? parseInt(days, 10) : 30);
  }

  @Get(':id')
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Detail serikat pekerja' })
  findById(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findRegistryById(tenantId, id);
  }

  @Post()
  @Permissions('admin:union:create')
  @ApiOperation({ summary: 'Buat serikat pekerja baru' })
  create(@TenantId() tenantId: string, @Body() dto: CreateUnionRegistryDto) {
    return this.service.createRegistry(tenantId, dto);
  }

  @Put(':id')
  @Permissions('admin:union:update')
  @ApiOperation({ summary: 'Update serikat pekerja' })
  update(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: CreateUnionRegistryDto) {
    return this.service.updateRegistry(tenantId, id, dto);
  }

  @Delete(':id')
  @Permissions('admin:union:delete')
  @ApiOperation({ summary: 'Hapus serikat pekerja' })
  delete(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.deleteRegistry(tenantId, id);
  }

  // ========================================================================
  // Union Officers
  // ========================================================================

  @Get(':id/officers')
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Daftar pengurus serikat' })
  getOfficers(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.getOfficers(tenantId, id);
  }

  @Post(':id/officers')
  @Permissions('admin:union:create')
  @ApiOperation({ summary: 'Tambah pengurus serikat' })
  addOfficer(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: CreateUnionOfficerDto,
  ) {
    return this.service.addOfficer(tenantId, id, dto);
  }

  @Put(':id/officers/:officerId')
  @Permissions('admin:union:update')
  @ApiOperation({ summary: 'Update pengurus serikat' })
  updateOfficer(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('officerId') officerId: string,
    @Body() dto: UpdateUnionOfficerDto,
  ) {
    return this.service.updateOfficer(tenantId, id, officerId, dto);
  }

  @Delete(':id/officers/:officerId')
  @Permissions('admin:union:delete')
  @ApiOperation({ summary: 'Hapus pengurus serikat' })
  removeOfficer(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('officerId') officerId: string,
  ) {
    return this.service.removeOfficer(tenantId, id, officerId);
  }

  // ========================================================================
  // Union Members
  // ========================================================================

  @Get(':id/members')
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Daftar anggota serikat' })
  getMembers(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.getMembers(tenantId, id);
  }

  @Post(':id/members')
  @Permissions('admin:union:create')
  @ApiOperation({ summary: 'Tambah anggota serikat' })
  addMember(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: CreateUnionMemberDto,
  ) {
    return this.service.addMember(tenantId, id, dto);
  }

  @Put(':id/members/:memberId')
  @Permissions('admin:union:update')
  @ApiOperation({ summary: 'Update anggota serikat' })
  updateMember(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateUnionMemberDto,
  ) {
    return this.service.updateMember(tenantId, id, memberId, dto);
  }

  @Delete(':id/members/:memberId')
  @Permissions('admin:union:delete')
  @ApiOperation({ summary: 'Hapus anggota serikat' })
  removeMember(@TenantId() tenantId: string, @Param('id') id: string, @Param('memberId') memberId: string) {
    return this.service.removeMember(tenantId, id, memberId);
  }

  // ========================================================================
  // Compliance
  // ========================================================================

  @Get('compliance/expiring')
  @Permissions('admin:union:read')
  @ApiOperation({ summary: 'Cek registrasi yang akan expired' })
  @ApiQuery({ name: 'days', required: false })
  checkExpiringReg(@TenantId() tenantId: string, @Query('days') days?: string) {
    return this.service.checkRegistrationsExpiring(tenantId, days ? parseInt(days, 10) : 30);
  }
}