import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Response } from 'express';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { FormsService } from './forms.service';
import {
  CreateFormDto,
  UpdateFormDto,
  SubmitFormResponseDto,
  DistributeFormDto,
  FormFilterDto,
} from './dto/forms.dto';

@ApiTags('Forms')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('forms')
export class FormsController {
  constructor(private readonly service: FormsService) {}

  // ——— Static routes before `:id` ———

  @Get('templates')
  @Permissions('forms:read')
  @ApiOperation({ summary: 'List built-in form templates' })
  getTemplates() {
    return this.service.getTemplates();
  }

  // ——— CRUD ———

  @Post()
  @Permissions('forms:create')
  @ApiOperation({ summary: 'Create a new form / survey / poll' })
  create(
    @TenantId() tenantId: string,
    @Body() dto: CreateFormDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.create(tenantId, dto, actorId);
  }

  @Get()
  @Permissions('forms:read')
  @ApiOperation({ summary: 'List forms with filters' })
  @ApiQuery({ name: 'type', required: false, enum: ['FORM', 'SURVEY', 'POLL'] })
  @ApiQuery({ name: 'status', required: false, enum: ['DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED'] })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  findAll(@TenantId() tenantId: string, @Query() filters: FormFilterDto) {
    return this.service.findAll(tenantId, filters);
  }

  @Get(':id')
  @Permissions('forms:read')
  @ApiOperation({ summary: 'Get form detail with fields' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Put(':id')
  @Permissions('forms:update')
  @ApiOperation({ summary: 'Update form (fields replaced when provided)' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateFormDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.update(tenantId, id, dto, actorId);
  }

  @Delete(':id')
  @Permissions('forms:delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete form' })
  async remove(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    await this.service.delete(tenantId, id, actorId);
    return { deleted: true };
  }

  // ——— Lifecycle ———

  @Post(':id/publish')
  @Permissions('forms:update')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Publish form (status -> ACTIVE, share token generated)' })
  publish(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.publish(tenantId, id, actorId);
  }

  @Post(':id/close')
  @Permissions('forms:update')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close form (status -> CLOSED)' })
  close(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.close(tenantId, id, actorId);
  }

  @Post(':id/duplicate')
  @Permissions('forms:create')
  @ApiOperation({ summary: 'Duplicate form with fields (as DRAFT)' })
  duplicate(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.duplicate(tenantId, id, actorId);
  }

  // ——— Responses & analytics ———

  @Get(':id/responses')
  @Permissions('forms:read')
  @ApiOperation({ summary: 'List form responses (paginated; anonymized for anonymous forms)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listResponses(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listResponses(tenantId, id, Number(page) || 1, Number(limit) || 20);
  }

  @Get(':id/analytics')
  @Permissions('forms:read')
  @ApiOperation({ summary: 'Aggregated per-field analytics (distributions, averages, completion)' })
  analytics(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.analytics(tenantId, id);
  }

  @Get(':id/responses/export')
  @Permissions('forms:export')
  @ApiOperation({ summary: 'Export responses as CSV' })
  async exportCsv(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.service.exportCsv(tenantId, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="form-${id}-${Date.now()}.csv"`);
    return csv;
  }

  @Post(':id/respond')
  @Permissions('ess:forms:respond')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit a form response (employee)' })
  submitResponse(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: SubmitFormResponseDto,
    @CurrentUser('employeeId') employeeId?: string,
    @CurrentUser('sub') userId?: string,
  ) {
    return this.service.submitResponse(tenantId, id, dto, { employeeId, userId });
  }

  @Post(':id/distribute')
  @Permissions('forms:distribute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Distribute form to targeted employees via notification' })
  distribute(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: DistributeFormDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.distribute(tenantId, id, dto, actorId);
  }
}

