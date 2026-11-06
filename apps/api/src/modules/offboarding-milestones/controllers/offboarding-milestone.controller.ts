import { Controller, Get, Post, Body, Patch, Param, Delete, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { OffboardingMilestone, TaskStatus } from '@prisma/client';
import { OffboardingMilestoneService } from '../services/offboarding-milestone.service';
import { CreateOffboardingMilestoneDto, UpdateOffboardingMilestoneDto, CompleteMilestoneDto } from '../dto/create-offboarding-milestone.dto';
import { Permissions } from '@common/decorators/permissions.decorator';

@ApiTags('Offboarding Milestones')
@Permissions('resignations:read', 'resignations:offboard', 'resignations:clearance:read', 'resignations:clearance:create', 'resignations:clearance:issue')
@Controller('offboarding-milestones')
export class OffboardingMilestoneController {
  constructor(private readonly service: OffboardingMilestoneService) {}

  @Get()
  @ApiOperation({ summary: 'List offboarding milestones' })
  async findAll(
    @TenantId() tenantId: string,
    @Query('resignationId') resignationId?: string,
    @Query('status') status?: TaskStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20
  ) {
    const result = await this.service.findAll(tenantId, resignationId, status);
    return { data: result.data, total: result.total, page, limit, totalPages: Math.ceil(result.total / limit) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a milestone' })
  @ApiParam({ name: 'id', type: String })
  async findOne(@TenantId() tenantId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Get('resignation/:resignationId')
  @ApiOperation({ summary: 'Get milestones by resignation' })
  async findByResignation(
    @TenantId() tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string
  ) {
    return this.service.findByResignation(tenantId, resignationId);
  }

  @Post('resignation/:resignationId')
  @ApiOperation({ summary: 'Create milestone' })
  async create(
    @TenantId() tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string,
    @Body() dto: CreateOffboardingMilestoneDto
  ) {
    return this.service.create(tenantId, resignationId, dto);
  }

  @Post('resignation/:resignationId/bulk')
  @ApiOperation({ summary: 'Bulk create milestones' })
  async bulkCreate(
    @TenantId() tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string,
    @Body() dto: { milestones: CreateOffboardingMilestoneDto[] }
  ) {
    return this.service.bulkCreate(tenantId, resignationId, dto.milestones);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update milestone' })
  async update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOffboardingMilestoneDto
  ) {
    return this.service.update(tenantId, id, dto);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Complete milestone' })
  async complete(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteMilestoneDto
  ) {
    return this.service.complete(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete milestone' })
  async remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.service.delete(tenantId, id);
  }

  @Post('resignation/:resignationId/generate-defaults')
  @ApiOperation({ summary: 'Generate default milestones for resignation' })
  async generateDefaults(
    @TenantId() tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string
  ) {
    return this.service.generateDefaultMilestones(tenantId, resignationId);
  }
}
