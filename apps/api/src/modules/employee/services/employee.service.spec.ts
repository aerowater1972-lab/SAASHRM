import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { EmployeeService } from './employee.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { BillingService } from '@modules/billing/services/billing.service';
import { EmployeeStatus } from '@prisma/client';

describe('EmployeeService', () => {
  let service: EmployeeService;
  let prisma: any;

  const mockPrisma = {
    employee: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    employeeDocument: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    employment: {
      findMany: jest.fn(),
    },
    tenant: {
      findFirst: jest.fn(),
    },
  };

  const mockEmployee = {
    id: 'emp-1',
    tenantId: 'default',
    employeeId: 'EMP001',
    fullName: 'John Doe',
    email: 'john@example.com',
    phone: '08123456789',
    status: EmployeeStatus.ACTIVE,
    gender: 'MALE',
    maritalStatus: 'SINGLE',
    startDate: new Date('2026-01-01'),
    birthDate: new Date('1990-01-01'),
    city: 'Jakarta',
    province: 'DKI Jakarta',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    employments: [],
    documents: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmployeeService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: BillingService, useValue: { assertEmployeeQuota: jest.fn().mockResolvedValue(undefined), assertStorageQuota: jest.fn().mockResolvedValue(undefined) } },
      ],
    }).compile();

    service = module.get<EmployeeService>(EmployeeService);
    prisma = module.get(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create an employee successfully', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(null);
      mockPrisma.employee.create.mockResolvedValue(mockEmployee);

      const dto = {
        employeeId: 'EMP001',
        fullName: 'John Doe',
        email: 'john@example.com',
        phone: '08123456789',
        gender: 'MALE',
        maritalStatus: 'SINGLE',
      };

      const result = await service.create('default', dto as any);

      expect(result).toEqual(mockEmployee);
      expect(mockPrisma.employee.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: 'default',
          employeeId: 'EMP001',
          fullName: 'John Doe',
          email: 'john@example.com',
        }),
        include: { employments: true, documents: true },
      });
    });

    it('should throw ConflictException if employeeId already exists', async () => {
      mockPrisma.employee.findUnique.mockResolvedValueOnce(mockEmployee);

      const dto = {
        employeeId: 'EMP001',
        fullName: 'John Doe',
        email: 'john@example.com',
      };

      await expect(service.create('default', dto as any)).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException if email already exists', async () => {
      mockPrisma.employee.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(mockEmployee);

      const dto = {
        employeeId: 'EMP002',
        fullName: 'Jane Doe',
        email: 'john@example.com',
      };

      await expect(service.create('default', dto as any)).rejects.toThrow(ConflictException);
    });

    it('should auto-generate employeeId when not provided (FR-03)', async () => {
      mockPrisma.employee.count.mockResolvedValue(0);
      mockPrisma.employee.findUnique.mockResolvedValue(null);
      mockPrisma.employee.create.mockResolvedValue({ ...mockEmployee, employeeId: 'EMP00001' });

      const dto = { fullName: 'Auto Gen', email: 'auto@example.com' };
      const result = await service.create('default', dto as any);

      expect(result.employeeId).toBe('EMP00001');
      expect(mockPrisma.employee.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ employeeId: 'EMP00001' }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('should return a paginated envelope when page is provided', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);
      mockPrisma.employee.count.mockResolvedValue(1);

      const filters = { page: 1, limit: 10 };
      const result = await service.findAll('default', filters as any);

      expect(result).toEqual({
        data: [mockEmployee],
        total: 1,
        page: 1,
        pageSize: 10,
      });
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 'default', deletedAt: null, status: { not: 'PENDING_ACTIVATION' } },
          orderBy: { createdAt: 'desc' },
          skip: 0,
          take: 10,
        }),
      );
    });

    it('should return all employees with filters (unpaginated)', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);

      const result = await service.findAll('default', {} as any);

      expect(result).toEqual([mockEmployee]);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 'default', deletedAt: null, status: { not: 'PENDING_ACTIVATION' } },
          orderBy: { createdAt: 'desc' },
        }),
      );
    });

    it('should apply search filter', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);

      await service.findAll('default', { search: 'John' } as any);

      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ fullName: { contains: 'John', mode: 'insensitive' } }),
            ]),
          }),
        }),
      );
    });

    it('excludes PENDING_ACTIVATION by default (BR-04)', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);
      await service.findAll('default', {} as any);
      const call = mockPrisma.employee.findMany.mock.calls[0][0];
      expect(call.where.status).toEqual({ not: 'PENDING_ACTIVATION' });
    });

    it('includes PENDING_ACTIVATION when includePending is set (BR-04)', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);
      await service.findAll('default', { includePending: true } as any);
      const call = mockPrisma.employee.findMany.mock.calls[0][0];
      expect(call.where.status).toBeUndefined();
    });

    it('honours an explicit status filter over the BR-04 default', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);
      await service.findAll('default', { status: 'PENDING_ACTIVATION' as any } as any);
      const call = mockPrisma.employee.findMany.mock.calls[0][0];
      expect(call.where.status).toBe('PENDING_ACTIVATION');
    });
  });

  describe('findOne', () => {
    it('should return an employee by id', async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(mockEmployee);

      const result = await service.findOne('default', 'emp-1');

      expect(result).toEqual(mockEmployee);
      expect(mockPrisma.employee.findFirst).toHaveBeenCalledWith({
        where: { id: 'emp-1', tenantId: 'default', deletedAt: null },
        include: expect.any(Object),
      });
    });

    it('should throw NotFoundException if employee not found', async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(null);

      await expect(service.findOne('default', 'nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update an employee successfully', async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(mockEmployee);
      mockPrisma.employee.update.mockResolvedValue({ ...mockEmployee, fullName: 'John Updated' });

      const result = await service.update('default', 'emp-1', { fullName: 'John Updated' });

      expect(result.fullName).toBe('John Updated');
    });

    it('should throw ConflictException if email already in use', async () => {
      mockPrisma.employee.findFirst
        .mockResolvedValueOnce(mockEmployee)
        .mockResolvedValueOnce({ id: 'emp-2', email: 'taken@example.com' });

      await expect(
        service.update('default', 'emp-1', { email: 'taken@example.com' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should not change employeeId on update (BR-01 immutability)', async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(mockEmployee);
      let captured: any;
      mockPrisma.employee.update.mockImplementation((args) => {
        captured = args;
        return Promise.resolve({ ...mockEmployee, ...args.data });
      });

      await service.update('default', 'emp-1', { employeeId: 'HACK', fullName: 'X' } as any);

      expect(captured.data.employeeId).toBeUndefined();
      expect(captured.data.fullName).toBe('X');
    });
  });

  describe('remove', () => {
    it('should soft-delete an employee', async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(mockEmployee);
      mockPrisma.employee.update.mockResolvedValue({
        ...mockEmployee,
        deletedAt: new Date(),
        status: EmployeeStatus.INACTIVE,
      });

      const result = await service.remove('default', 'emp-1');

      expect(result.deletedAt).toBeDefined();
      expect(result.status).toBe(EmployeeStatus.INACTIVE);
      expect(mockPrisma.employee.update).toHaveBeenCalledWith({
        where: { id: 'emp-1' },
        data: { deletedAt: expect.any(Date), status: EmployeeStatus.INACTIVE },
      });
    });
  });

  describe('bulkImport', () => {
    it('should import employees and return summary', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(null);
      mockPrisma.employee.create.mockResolvedValue(mockEmployee);

      const employees = [
        { employeeId: 'EMP001', fullName: 'John', email: 'john@test.com' },
        { employeeId: 'EMP002', fullName: 'Jane', email: 'jane@test.com' },
      ];

      const result = await service.bulkImport('default', employees as any);

      expect(result.created).toBe(2);
      expect(result.skipped).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it('should skip duplicates in bulk import', async () => {
      mockPrisma.employee.findUnique
        .mockResolvedValueOnce(mockEmployee)
        .mockResolvedValueOnce(null);
      mockPrisma.employee.create.mockResolvedValue(mockEmployee);

      const employees = [
        { employeeId: 'EMP001', fullName: 'John', email: 'john@test.com' },
        { employeeId: 'EMP002', fullName: 'Jane', email: 'jane@test.com' },
      ];

      const result = await service.bulkImport('default', employees as any);

      expect(result.created).toBe(1);
      expect(result.skipped).toBe(1);
    });
  });

  describe('export', () => {
    it('should export employees as flat array', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([mockEmployee]);

      const result = await service.export('default', {} as any);

      expect(result).toEqual([
        expect.objectContaining({
          employeeId: 'EMP001',
          fullName: 'John Doe',
          email: 'john@example.com',
        }),
      ]);
    });
  });

  describe('getWlkReport', () => {
    const empRow = (over: any) => ({
      id: 'e-1',
      gender: 'MALE',
      status: 'ACTIVE',
      startDate: new Date('2020-01-10'),
      employments: [{ type: 'PERMANENT', isActive: true, startDate: new Date('2020-01-10'), endDate: null, department: { id: 'd-1', name: 'HR' } }],
      ...over,
    });

    beforeEach(() => {
      mockPrisma.tenant.findFirst.mockResolvedValue({ id: 't1', name: 'PT Uji' });
    });

    it('mengelompokkan gender, tipe, departemen, mutasi', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([
        empRow({}),
        empRow({ id: 'e-2', gender: 'FEMALE', startDate: new Date('2026-03-01'), employments: [{ type: 'CONTRACT', isActive: true, startDate: new Date('2026-03-01'), endDate: null, department: { id: 'd-2', name: 'IT' } }] }),
        empRow({ id: 'e-3', status: 'INACTIVE', employments: [{ type: 'PERMANENT', isActive: false, startDate: new Date('2019-01-10'), endDate: new Date('2026-02-01'), department: { id: 'd-1', name: 'HR' } }] }),
      ]);

      const r = await service.getWlkReport('t1', 2026);

      expect(r.total).toBe(3);
      expect(r.active).toBe(2);
      expect(r.byGender).toEqual({ MALE: 2, FEMALE: 1 });
      expect(r.byEmploymentType).toEqual({ PERMANENT: 2, CONTRACT: 1 });
      expect(r.byDepartment).toEqual({ HR: 1, IT: 1 });
      expect(r.newHires).toBe(1);
      expect(r.leavers).toBe(1);
      expect(r.tenant).toEqual({ id: 't1', name: 'PT Uji' });
    });

    it('tanpa gender/departemen masuk UNKNOWN/TANPA_DEPARTEMEN', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([
        { id: 'e-9', gender: null, status: 'ACTIVE', startDate: new Date('2020-01-10'), employments: [] },
      ]);

      const r = await service.getWlkReport('t1', 2026);

      expect(r.byGender).toEqual({ UNKNOWN: 1 });
      expect(r.byDepartment).toEqual({ TANPA_DEPARTEMEN: 1 });
    });
  });

  describe('uploadDocument', () => {
    it('should upload a document for an employee', async () => {
      mockPrisma.employee.findFirst.mockResolvedValue(mockEmployee);
      mockPrisma.employeeDocument.create.mockResolvedValue({
        id: 'doc-1',
        employeeId: 'emp-1',
        fileName: 'resume.pdf',
      });

      const file = { originalname: 'resume.pdf', path: '/uploads/resume.pdf', size: 1024, mimetype: 'application/pdf' } as Express.Multer.File;
      const result = await service.uploadDocument('default', 'emp-1', file, 'ID_CARD');

      expect(result.fileName).toBe('resume.pdf');
    });
  });
});
