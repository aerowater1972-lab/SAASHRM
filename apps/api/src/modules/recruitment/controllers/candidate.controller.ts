import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser, JwtUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { CandidateService } from '../services/candidate.service';
import { CreateCandidateDto } from '../dto/create-candidate.dto';
import { CandidateListQueryDto } from '../dto/candidate-list-query.dto';
import { BulkCreateCandidatesDto } from '../dto/bulk-candidates.dto';
import { TalentPoolDto, ParseCvDto } from '../dto/assessment.dto';
import { CandidateStatus } from '@prisma/client';

@ApiTags('Recruitment - Candidates')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('recruitment/candidates')
export class CandidateController {
  constructor(private readonly candidateService: CandidateService) {}

  @Post()
  @Permissions('recruitment:candidate:create')
  @ApiOperation({ summary: 'Create a new candidate' })
  create(@TenantId() tenantId: string, @Body() dto: CreateCandidateDto) {
    return this.candidateService.create(tenantId, dto);
  }

  @Get()
  @Permissions('recruitment:candidate:read')
  @ApiOperation({ summary: 'Get all candidates with filters' })
  @ApiQuery({ name: 'status', required: false, enum: CandidateStatus })
  @ApiQuery({ name: 'source', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  findAll(
    @TenantId() tenantId: string,
    @Query() filters: CandidateListQueryDto,
  ) {
    return this.candidateService.findAll(tenantId, filters);
  }

  @Post('bulk')
  @Permissions('recruitment:candidate:create')
  @ApiOperation({ summary: 'Bulk add candidates (max 500 rows, partial-success per row)' })
  bulkCreate(@TenantId() tenantId: string, @Body() dto: BulkCreateCandidatesDto) {
    return this.candidateService.bulkCreate(tenantId, dto.rows);
  }

  @Get('export')
  @Permissions('recruitment:candidate:read')
  @ApiOperation({ summary: 'Export candidate data to CSV' })
  async export(
    @TenantId() tenantId: string,
    @Query() filters: CandidateListQueryDto,
    @Res() res: Response,
  ) {
    const csv = await this.candidateService.exportCsv(tenantId, filters);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="candidates-${Date.now()}.csv"`);
    res.send(csv);
  }

  @Get(':id')
  @Permissions('recruitment:candidate:read')
  @ApiOperation({ summary: 'Get candidate by ID' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.candidateService.findOne(tenantId, id);
  }

  @Put(':id')
  @Permissions('recruitment:candidate:update')
  @ApiOperation({ summary: 'Update candidate' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateCandidateDto>,
  ) {
    return this.candidateService.update(tenantId, id, dto);
  }

  @Post(':id/apply')
  @Permissions('recruitment:application:create')
  @ApiOperation({ summary: 'Apply candidate to a job posting' })
  @ApiQuery({ name: 'jobPostingId', required: true, type: String })
  @ApiQuery({ name: 'expectedSalary', required: false, type: Number })
  apply(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Query('jobPostingId') jobPostingId: string,
    @Query('expectedSalary') expectedSalary?: number,
  ) {
    return this.candidateService.apply(tenantId, id, jobPostingId, expectedSalary);
  }

  @Post('purge/expired')
  @Permissions('recruitment:candidate:delete')
  @ApiOperation({
    summary: 'BR-05: purge PII of rejected candidates whose retention window elapsed',
  })
  purgeExpired(@TenantId() _tenantId: string) {
    return this.candidateService.purgeExpiredCandidates();
  }

  @Post(':id/ai-score')
  @Permissions('recruitment:candidate:update')
  @ApiOperation({ summary: 'Set AI screening score for a candidate' })
  updateAiScore(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() body: { score: number; reason?: string },
    @CurrentUser() user?: JwtUser,
  ) {
    return this.candidateService.updateAiScore(tenantId, id, body.score, body.reason, user?.sub);
  }

  @Post(':id/talent-pool')
  @Permissions('recruitment:candidate:update')
  @ApiOperation({ summary: 'Toggle candidate talent pool membership' })
  toggleTalentPool(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.candidateService.toggleTalentPool(tenantId, id, user?.sub);
  }

  @Post(':id/parse-cv')
  @Permissions('recruitment:candidate:update')
  @ApiOperation({ summary: 'Store parsed CV text for a candidate' })
  parseCv(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: ParseCvDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.candidateService.parseCv(tenantId, id, dto, user?.sub);
  }

  @Post(':id/schedule-purge')
  @Permissions('recruitment:candidate:delete')
  @ApiOperation({ summary: 'BR-05: schedule PII purge for a rejected candidate' })
  schedulePurge(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.candidateService.schedulePurge(tenantId, id, new Date());
  }

  @Post(':id/anonymize')
  @Permissions('recruitment:candidate:delete')
  @ApiOperation({ summary: 'BR-05: anonymize a candidate\'s PII' })
  anonymizeCandidate(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.candidateService.anonymizeCandidate(tenantId, id, new Date());
  }
}
