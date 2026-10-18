import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards} from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser, JwtUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { JobPostingService } from '../services/job-posting.service';
import { CreateJobPostingDto } from '../dto/create-job-posting.dto';
import { PostingChannel } from '../dto/create-job-posting.dto';
import { JobPostingListQueryDto } from '../dto/job-posting-list-query.dto';
import { PostingStatus } from '@prisma/client';

@ApiTags('Recruitment - Job Postings')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('recruitment/jobs')
export class JobPostingController {
  constructor(private readonly jobPostingService: JobPostingService) {}

  @Post()
  @Permissions('recruitment:job:create')
  @ApiOperation({ summary: 'Create a new job posting' })
  create(@TenantId() tenantId: string, @Body() dto: CreateJobPostingDto) {
    return this.jobPostingService.create(tenantId, dto);
  }

  @Get()
  @Permissions('recruitment:job:read')
  @ApiOperation({ summary: 'Get all job postings with filters' })
  @ApiQuery({ name: 'status', required: false, enum: PostingStatus })
  @ApiQuery({ name: 'departmentId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  findAll(
    @TenantId() tenantId: string,
    @Query() filters: JobPostingListQueryDto,
  ) {
    return this.jobPostingService.findAll(tenantId, filters);
  }

  @Get(':id')
  @Permissions('recruitment:job:read')
  @ApiOperation({ summary: 'Get job posting by ID' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.jobPostingService.findOne(tenantId, id);
  }

  @Put(':id')
  @Permissions('recruitment:job:update')
  @ApiOperation({ summary: 'Update job posting' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateJobPostingDto>,
  ) {
    return this.jobPostingService.update(tenantId, id, dto);
  }

  @Post(':id/publish')
  @Permissions('recruitment:job:publish')
  @ApiOperation({ summary: 'Publish a draft job posting' })
  publish(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser() user?: JwtUser) {
    return this.jobPostingService.publish(tenantId, id, user?.sub);
  }

  @Post(':id/close')
  @Permissions('recruitment:job:update')
  @ApiOperation({ summary: 'Close a job posting' })
  close(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser() user?: JwtUser) {
    return this.jobPostingService.close(tenantId, id, user?.sub);
  }

  @Post(':id/publish/multi-portal')
  @Permissions('recruitment:job:publish')
  @ApiOperation({ summary: 'Publish a job posting to multiple portals' })
  publishMultiPortal(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() body: { channels: PostingChannel[] },
    @CurrentUser() user?: JwtUser,
  ) {
    return this.jobPostingService.publishMultiPortal(tenantId, id, body.channels, user?.sub);
  }

  @Post(':id/share-token')
  @Permissions('recruitment:job:publish')
  @ApiOperation({ summary: 'Generate a shareable apply link for a published job' })
  generateShareToken(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.jobPostingService.generateShareToken(tenantId, id, user?.sub);
  }
}
