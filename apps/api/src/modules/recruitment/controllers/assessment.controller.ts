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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser, JwtUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AssessmentService } from '../services/assessment.service';
import { CreateAssessmentDto, InviteAssessmentDto, SubmitAssessmentDto } from '../dto/assessment.dto';

@ApiTags('Recruitment - Assessments')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('recruitment/assessments')
export class AssessmentController {
  constructor(private readonly assessments: AssessmentService) {}

  @Post()
  @Permissions('recruitment:interview:create')
  @ApiOperation({ summary: 'Create assessment template with questions (Talenta custom assessment builder)' })
  create(@TenantId() tenantId: string, @Body() dto: CreateAssessmentDto, @CurrentUser() user?: JwtUser) {
    return this.assessments.create(tenantId, dto, user?.sub);
  }

  @Get()
  @Permissions('recruitment:interview:read')
  @ApiOperation({ summary: 'List assessment templates' })
  @ApiQuery({ name: 'jobPostingId', required: false, type: String })
  list(@TenantId() tenantId: string, @Query('jobPostingId') jobPostingId?: string) {
    return this.assessments.list(tenantId, jobPostingId);
  }

  @Get(':id')
  @Permissions('recruitment:interview:read')
  @ApiOperation({ summary: 'Get assessment template with results' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.assessments.findOne(tenantId, id);
  }

  @Post('invite')
  @Permissions('recruitment:interview:create')
  @ApiOperation({ summary: 'Invite a candidate application to an assessment (individual or bulk via repeated calls)' })
  invite(@TenantId() tenantId: string, @Body() dto: InviteAssessmentDto, @CurrentUser() user?: JwtUser) {
    return this.assessments.invite(tenantId, dto.applicationId, dto.assessmentId, user?.sub);
  }

  @Post('results/:id/submit')
  @Permissions('recruitment:interview:score')
  @ApiOperation({ summary: 'Submit assessment answers; MCQ & rating auto-scored in real time' })
  submit(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: SubmitAssessmentDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.assessments.submit(tenantId, id, dto, user?.sub);
  }

  @Get('results/by-application/:applicationId')
  @Permissions('recruitment:interview:read')
  @ApiOperation({ summary: 'List assessment results for an application' })
  byApplication(@TenantId() tenantId: string, @Param('applicationId') applicationId: string) {
    return this.assessments.byApplication(tenantId, applicationId);
  }
}
