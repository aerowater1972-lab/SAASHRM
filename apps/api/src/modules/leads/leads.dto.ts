export interface CreateLeadDto {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  companySize?: '50' | '200' | '500';
  industry?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPage: string;
  consent: boolean;
}

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  companySize?: string;
  industry?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPage: string;
  consent: boolean;
  status: 'new' | 'contacted' | 'qualified' | 'won';
  createdAt: Date;
}