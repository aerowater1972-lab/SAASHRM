import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { CreateLeadDto, Lead } from './leads.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateLeadDto): Promise<Lead> {
    const leadId = randomUUID();
    const lead: Lead = {
      id: leadId,
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      company: dto.company,
      companySize: dto.companySize,
      industry: dto.industry,
      utmSource: dto.utmSource,
      utmMedium: dto.utmMedium,
      utmCampaign: dto.utmCampaign,
      utmContent: dto.utmContent,
      utmTerm: dto.utmTerm,
      landingPage: dto.landingPage,
      consent: dto.consent,
      status: 'new',
      createdAt: new Date(),
    };

    console.log('Lead captured:', lead.id, lead.email, lead.company);

    return lead;
  }

  async list(status?: string): Promise<Lead[]> {
    return [];
  }

  async get(id: string): Promise<Lead | null> {
    return null;
  }

  async dedup(email: string, company?: string): Promise<Lead | null> {
    return null;
  }
}