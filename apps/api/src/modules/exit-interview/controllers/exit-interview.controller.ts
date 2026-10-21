import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ExitInterviewService } from '../services/exit-interview.service';
import { CreateExitInterviewDto, CreateExitSurveyDto } from '../dto/create-exit-interview.dto';

@ApiTags('Exit Interview')
@Controller('exit-interview')
export class ExitInterviewController {
  constructor(private readonly service: ExitInterviewService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get exit interview statistics' })
  async getStats(@Query('tenantId') tenantId: string) {
    return this.service.getStats(tenantId);
  }

  @Get('trends')
  @ApiOperation({ summary: 'Get exit interview monthly trend' })
  async getTrends(@Query('tenantId') tenantId: string, @Query('months') months = '6') {
    return this.service.getMonthlyTrend(tenantId, Number(months));
  }

  @Post('resignation/:resignationId')
  @ApiOperation({ summary: 'Create exit interview (HR only)' })
  async create(
    @Query('tenantId') tenantId: string,
    @Param('resignationId') resignationId: string,
    @Body() dto: CreateExitInterviewDto
  ) {
    return this.service.create(tenantId, resignationId, dto);
  }

  @Post('survey')
  @ApiOperation({ summary: 'Create exit survey (employee self-service)' })
  async createSurvey(
    @Query('tenantId') tenantId: string,
    @Query('employeeId') employeeId: string,
    @Body() dto: CreateExitSurveyDto
  ) {
    return this.service.createSurvey(tenantId, employeeId, dto);
  }

  @Post('survey/:exitInterviewId')
  @ApiOperation({ summary: 'Update exit survey (employee self-service)' })
  async updateSurvey(
    @Query('tenantId') tenantId: string,
    @Param('exitInterviewId') exitInterviewId: string,
    @Body() dto: CreateExitSurveyDto
  ) {
    return this.service.updateSurvey(exitInterviewId, tenantId, dto);
  }
}
