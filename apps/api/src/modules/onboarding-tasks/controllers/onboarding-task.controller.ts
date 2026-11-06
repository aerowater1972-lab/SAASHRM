import { Controller, Get, Post, Body, Patch, Param, Delete, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { PrismaService } from '@common/prisma/prisma.service';
import { OnboardingTaskStatus } from '@prisma/client';
import { OnboardingTaskService } from '../services/onboarding-task.service';
import { CreateOnboardingTaskDto, UpdateOnboardingTaskDto, CompleteOnboardingTaskDto } from '../dto/create-onboarding-task.dto';
import { Permissions } from '@common/decorators/permissions.decorator';

@ApiTags('Onboarding Tasks')
@Permissions('recruitment:onboarding:read', 'recruitment:onboarding:create', 'recruitment:onboarding:update', 'recruitment:onboarding:complete', 'ess:onboarding:read', 'ess:onboarding:complete')
@Controller('onboarding-tasks')
export class OnboardingTaskController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly service: OnboardingTaskService
  ) {}

  @Get()
  @ApiOperation({ summary: 'List onboarding tasks (filter by employee & status)' })
  async findAll(
    @TenantId() tenantId: string,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: OnboardingTaskStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20
  ) {
    const result = await this.service.findAll(tenantId, employeeId, status);
    return { data: result.data, total: result.total, page, limit, totalPages: Math.ceil(result.total / limit) };
  }

  @Get('employee/:employeeId')
  @ApiOperation({ summary: 'Get onboarding tasks for a specific employee' })
  @ApiParam({ name: 'employeeId', type: String })
  async findByEmployee(
    @TenantId() tenantId: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string
  ) {
    return this.service.getByEmployee(tenantId, employeeId);
  }

  @Get('employee/:employeeId/completion-rate')
  @ApiOperation({ summary: 'Get completion rate for employee onboarding' })
  async getCompletionRate(
    @TenantId() tenantId: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string
  ) {
    return this.service.getByEmployeeWithCompletionRate(tenantId, employeeId);
  }

  @Post('employee/:employeeId')
  @ApiOperation({ summary: 'Create onboarding task' })
  async create(
    @TenantId() tenantId: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: CreateOnboardingTaskDto
  ) {
    return this.service.create(tenantId, employeeId, dto);
  }

  @Post('employee/:employeeId/bulk')
  @ApiOperation({ summary: 'Bulk create onboarding tasks' })
  async bulkCreate(
    @TenantId() tenantId: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: { tasks: CreateOnboardingTaskDto[] }
  ) {
    return this.service.bulkCreate(tenantId, employeeId, dto.tasks);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update onboarding task' })
  async update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOnboardingTaskDto
  ) {
    return this.service.update(tenantId, id, dto);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Mark task as completed' })
  async complete(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteOnboardingTaskDto
  ) {
    return this.service.complete(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete onboarding task' })
  async remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.service.delete(tenantId, id);
  }
}
