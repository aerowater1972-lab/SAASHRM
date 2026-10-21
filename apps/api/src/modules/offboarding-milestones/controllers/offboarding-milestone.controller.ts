import { Controller, Get, Post, Body, Patch, Param, Delete, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { OffboardingMilestone, TaskStatus } from '@prisma/client';
import { OffboardingMilestoneService } from '../services/offboarding-milestone.service';
import { CreateOffboardingMilestoneDto, UpdateOffboardingMilestoneDto, CompleteMilestoneDto } from '../dto/create-offboarding-milestone.dto';

@ApiTags('Offboarding Milestones')
@Controller('offboarding-milestones')
export class OffboardingMilestoneController {
  constructor(private readonly service: OffboardingMilestoneService) {}

  @Get()
  @ApiOperation({ summary: 'List offboarding milestones' })
  async findAll(
    @Query('tenantId') tenantId: string,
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
  async findOne(@Query('tenantId') tenantId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Get('resignation/:resignationId')
  @ApiOperation({ summary: 'Get milestones by resignation' })
  async findByResignation(
    @Query('tenantId') tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string
  ) {
    return this.service.findByResignation(tenantId, resignationId);
  }

  @Post('resignation/:resignationId')
  @ApiOperation({ summary: 'Create milestone' })
  async create(
    @Query('tenantId') tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string,
    @Body() dto: CreateOffboardingMilestoneDto
  ) {
    return this.service.create(tenantId, resignationId, dto);
  }

  @Post('resignation/:resignationId/bulk')
  @ApiOperation({ summary: 'Bulk create milestones' })
  async bulkCreate(
    @Query('tenantId') tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string,
    @Body() dto: { milestones: CreateOffboardingMilestoneDto[] }
  ) {
    return this.service.bulkCreate(tenantId, resignationId, dto.milestones);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update milestone' })
  async update(
    @Query('tenantId') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOffboardingMilestoneDto
  ) {
    return this.service.update(tenantId, id, dto);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Complete milestone' })
  async complete(
    @Query('tenantId') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteMilestoneDto
  ) {
    return this.service.complete(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete milestone' })
  async remove(
    @Query('tenantId') tenantId: string,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.service.delete(tenantId, id);
  }

  @Post('resignation/:resignationId/generate-defaults')
  @ApiOperation({ summary: 'Generate default milestones for resignation' })
  async generateDefaults(
    @Query('tenantId') tenantId: string,
    @Param('resignationId', ParseUUIDPipe) resignationId: string
  ) {
    return this.service.generateDefaultMilestones(tenantId, resignationId);
  }
}
