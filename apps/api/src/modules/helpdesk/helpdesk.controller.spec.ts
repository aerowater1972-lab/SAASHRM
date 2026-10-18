import { Test, TestingModule } from '@nestjs/testing';
import { HelpdeskController } from './helpdesk.controller';
import { HelpdeskTicketService, TICKET_CATEGORIES } from './helpdesk-ticket.service';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ForbiddenException } from '@nestjs/common';

describe('HelpdeskController', () => {
  let controller: HelpdeskController;
  let service: HelpdeskTicketService;

  const mockService = {
    createTicket: jest.fn(),
    listMyTickets: jest.fn(),
    getTicket: jest.fn(),
    addComment: jest.fn(),
    rateTicket: jest.fn(),
    listTickets: jest.fn(),
    bulkAssign: jest.fn(),
    bulkUpdateStatus: jest.fn(),
    getStats: jest.fn(),
    escalateOverdueTickets: jest.fn(),
    searchKnowledgeBase: jest.fn(),
    suggestKnowledgeBase: jest.fn(),
    getKnowledgeBaseArticle: jest.fn(),
    rateKnowledgeBaseArticle: jest.fn(),
    listKnowledgeBaseArticles: jest.fn(),
    createKnowledgeBaseArticle: jest.fn(),
    updateKnowledgeBaseArticle: jest.fn(),
    deleteKnowledgeBaseArticle: jest.fn(),
  };

  const mockReq = (overrides: any = {}) => ({
    user: {
      sub: 'user-1',
      employeeId: 'emp-1',
      tenantId: 'tenant-1',
      permissions: ['helpdesk:view', 'helpdesk:create', 'helpdesk:manage'],
      ...overrides,
    },
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HelpdeskController],
      providers: [
        { provide: HelpdeskTicketService, useValue: mockService },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(HelpdeskController);
    service = module.get(HelpdeskTicketService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('createTicket', () => {
    it('delegates to service with tenantId, employeeId and body', async () => {
      const dto = { category: 'PAYROLL' as typeof TICKET_CATEGORIES[number], title: 'Gaji belum masuk', description: 'Gaji Januari belum diterima' };
      mockService.createTicket.mockResolvedValue({ id: 't-1', ticketNumber: 'HD-202601-0001' });
      const req = mockReq();
      const result = await controller.createTicket(req, dto);
      expect(service.createTicket).toHaveBeenCalledWith('tenant-1', 'emp-1', dto);
      expect(result).toEqual({ id: 't-1', ticketNumber: 'HD-202601-0001' });
    });
  });

  describe('listMyTickets', () => {
    it('delegates to service with tenantId, employeeId and filters', async () => {
      mockService.listMyTickets.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
      const req = mockReq();
      const result = await controller.listMyTickets(req, 'OPEN', 1, 20);
      expect(service.listMyTickets).toHaveBeenCalledWith('tenant-1', 'emp-1', { status: 'OPEN', page: 1, limit: 20 });
      expect(result).toEqual({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
    });
  });

  describe('getTicket', () => {
    it('delegates to service with tenantId, ticketId and actor', async () => {
      mockService.getTicket.mockResolvedValue({ id: 't-1', employeeId: 'emp-1' });
      const req = mockReq();
      const result = await controller.getTicket(req, 't-1');
      expect(service.getTicket).toHaveBeenCalledWith('tenant-1', 't-1', expect.objectContaining({
        userId: 'user-1',
        employeeId: 'emp-1',
        isAdmin: true,
      }));
      expect(result).toEqual({ id: 't-1', employeeId: 'emp-1' });
    });

    it('forbids non-admin access to other employee ticket', async () => {
      mockService.getTicket.mockRejectedValue(new ForbiddenException('Anda tidak memiliki akses ke ticket ini'));
      const req = mockReq({ user: { sub: 'user-1', employeeId: 'emp-1', tenantId: 'tenant-1', permissions: ['helpdesk:view'] } });
      await expect(controller.getTicket(req, 't-2')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('addComment', () => {
    it('delegates to service with tenantId, ticketId, actor and body', async () => {
      mockService.addComment.mockResolvedValue({ id: 'c-1', content: 'Tanggapan admin' });
      const req = mockReq();
      const body = { content: 'Tanggapan admin', isInternal: true };
      const result = await controller.addComment(req, 't-1', body);
      expect(service.addComment).toHaveBeenCalledWith('tenant-1', 't-1', expect.objectContaining({ isAdmin: true }), body);
      expect(result).toEqual({ id: 'c-1', content: 'Tanggapan admin' });
    });
  });

  describe('bulk assign (alias mobile path)', () => {
    it('delegates to service bulkAssign', async () => {
      mockService.bulkAssign.mockResolvedValue({ updated: 2, failed: 0, results: [] });
      const req = mockReq();
      const body = { ids: ['t-1', 't-2'], assignedToId: 'hr-1' };
      const result = await controller.bulkAssignTicketsMobile(req, body);
      expect(service.bulkAssign).toHaveBeenCalledWith('tenant-1', ['t-1', 't-2'], 'hr-1');
      expect(result).toEqual({ updated: 2, failed: 0, results: [] });
    });
  });

  describe('bulk update status (alias mobile path)', () => {
    it('delegates to service bulkUpdateStatus', async () => {
      mockService.bulkUpdateStatus.mockResolvedValue({ updated: 2, failed: 0, results: [] });
      const req = mockReq();
      const body = { ids: ['t-1', 't-2'], status: 'RESOLVED' as const };
      const result = await controller.bulkUpdateStatusMobile(req, body);
      expect(service.bulkUpdateStatus).toHaveBeenCalledWith('tenant-1', ['t-1', 't-2'], 'RESOLVED');
      expect(result).toEqual({ updated: 2, failed: 0, results: [] });
    });
  });

  describe('getStats', () => {
    it('delegates to service with tenantId', async () => {
      mockService.getStats.mockResolvedValue({ total: 5, overdueCount: 2, byStatus: {}, byCategory: [], byPriority: {}, avgResolutionHours: 0, avgFirstResponseHours: 0, slaComplianceRate: 100, avgSatisfaction: 0, satisfactionCount: 0 });
      const req = mockReq();
      const result = await controller.getStats(req);
      expect(service.getStats).toHaveBeenCalledWith('tenant-1');
      expect(result.total).toBe(5);
    });
  });

  describe('escalateOverdue', () => {
    it('delegates to service escalateOverdueTickets', async () => {
      mockService.escalateOverdueTickets.mockResolvedValue({ escalated: 3 });
      const result = await controller.escalateOverdue();
      expect(service.escalateOverdueTickets).toHaveBeenCalled();
      expect(result).toEqual({ escalated: 3 });
    });
  });

  describe('searchKnowledgeBase', () => {
    it('delegates to service with tenantId, query and limit', async () => {
      mockService.searchKnowledgeBase.mockResolvedValue([{ id: 'kb-1', title: 'Cara cuti' }]);
      const req = mockReq();
      const result = await controller.searchKb(req, 'cuti', 20);
      expect(service.searchKnowledgeBase).toHaveBeenCalledWith('tenant-1', 'cuti', 20);
      expect(result).toEqual([{ id: 'kb-1', title: 'Cara cuti' }]);
    });
  });

  describe('getKbArticle', () => {
    it('delegates to service with tenantId and articleId', async () => {
      mockService.getKnowledgeBaseArticle.mockResolvedValue({ id: 'kb-1', title: 'Cara cuti', viewCount: 1 });
      const req = mockReq();
      const result = await controller.getKbArticle(req, 'kb-1');
      expect(service.getKnowledgeBaseArticle).toHaveBeenCalledWith('tenant-1', 'kb-1');
      expect(result).toEqual({ id: 'kb-1', title: 'Cara cuti', viewCount: 1 });
    });
  });

  describe('rateKbArticle', () => {
    it('delegates to service with tenantId, articleId and helpful', async () => {
      mockService.rateKnowledgeBaseArticle.mockResolvedValue({ id: 'kb-1', helpfulCount: 1 });
      const req = mockReq();
      const result = await controller.rateKbArticle(req, 'kb-1', { helpful: true });
      expect(service.rateKnowledgeBaseArticle).toHaveBeenCalledWith('tenant-1', 'kb-1', true);
      expect(result).toEqual({ id: 'kb-1', helpfulCount: 1 });
    });
  });

  describe('listKbArticles (admin)', () => {
    it('delegates to service with tenantId and optional category', async () => {
      mockService.listKnowledgeBaseArticles.mockResolvedValue([{ id: 'kb-1', title: 'Cara cuti' }]);
      const req = mockReq();
      const result = await controller.listKbArticles(req, 'POLICY');
      expect(service.listKnowledgeBaseArticles).toHaveBeenCalledWith('tenant-1', 'POLICY');
      expect(result).toEqual([{ id: 'kb-1', title: 'Cara cuti' }]);
    });
  });

  describe('createKbArticle (admin)', () => {
    it('delegates to service with tenantId, userId and body', async () => {
      mockService.createKnowledgeBaseArticle.mockResolvedValue({ id: 'kb-1', title: 'Cara cuti' });
      const req = mockReq();
      const body = { category: 'POLICY' as typeof TICKET_CATEGORIES[number], title: 'Cara cuti', content: 'Isi artikel', tags: ['cuti'] };
      const result = await controller.createKbArticle(req, body);
      expect(service.createKnowledgeBaseArticle).toHaveBeenCalledWith('tenant-1', 'user-1', body);
      expect(result).toEqual({ id: 'kb-1', title: 'Cara cuti' });
    });
  });

  describe('updateKbArticle (admin)', () => {
    it('delegates to service with tenantId, articleId and body', async () => {
      mockService.updateKnowledgeBaseArticle.mockResolvedValue({ id: 'kb-1', title: 'Judul baru' });
      const req = mockReq();
      const body = { title: 'Judul baru' };
      const result = await controller.updateKbArticle(req, 'kb-1', body);
      expect(service.updateKnowledgeBaseArticle).toHaveBeenCalledWith('tenant-1', 'kb-1', body);
      expect(result).toEqual({ id: 'kb-1', title: 'Judul baru' });
    });
  });

  describe('deleteKbArticle (admin)', () => {
    it('delegates to service with tenantId and articleId', async () => {
      mockService.deleteKnowledgeBaseArticle.mockResolvedValue({ id: 'kb-1', deletedAt: new Date() });
      const req = mockReq();
      const result = await controller.deleteKbArticle(req, 'kb-1');
      expect(service.deleteKnowledgeBaseArticle).toHaveBeenCalledWith('tenant-1', 'kb-1');
      expect(result).toEqual({ id: 'kb-1', deletedAt: expect.any(Date) });
    });
  });
});