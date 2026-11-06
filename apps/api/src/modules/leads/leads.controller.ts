import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { LeadsService } from './leads.service';
import { CreateLeadDto, Lead } from './leads.dto';
import { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '@common/decorators/public.decorator';

@Controller('api/leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Public()
  async create(@Body() dto: CreateLeadDto, @Req() req: Request): Promise<Lead> {
    return await this.leadsService.create(dto);
  }

  @Get()
  async list(@Query('status') status?: string): Promise<Lead[]> {
    return await this.leadsService.list(status);
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<Lead | null> {
    return await this.leadsService.get(id);
  }
}