import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { DocumentService } from './document.service';
import { PrismaService } from '@common/prisma/prisma.service';

describe('DocumentService', () => {
  let service: DocumentService;

  const mockPrisma = {
    documentCategory: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    document: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    documentVersion: { create: jest.fn() },
    documentActivity: { create: jest.fn(), findMany: jest.fn() },
    documentPermission: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    documentSignature: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    documentTemplateVariable: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findFirst: jest.fn(),
    },
    documentGeneration: {
      create: jest.fn(),
      update: jest.fn(),
    },
    employee: { findFirst: jest.fn() },
    employeeDocument: { create: jest.fn() },
    department: { findFirst: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<DocumentService>(DocumentService);
  });

  afterEach(() => jest.clearAllMocks());

  it('create: menyimpan dokumen + versi awal + activity (success path)', async () => {
    const document = { id: 'doc1', tenantId: 't1', title: 'SOP Cuti', version: 1 };
    mockPrisma.document.create.mockResolvedValue(document);
    mockPrisma.documentVersion.create.mockResolvedValue({ id: 'v1', version: 1 });
    mockPrisma.documentActivity.create.mockResolvedValue({ id: 'act1' });

    const result = await service.create('t1', 'u1', {
      title: 'SOP Cuti',
      content: 'Isi SOP',
    });

    expect(result).toEqual(document);
    expect(mockPrisma.document.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: 't1',
          createdById: 'u1',
          title: 'SOP Cuti',
          version: 1,
        }),
      }),
    );
    expect(mockPrisma.documentVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ documentId: 'doc1', version: 1 }),
      }),
    );
    expect(mockPrisma.documentActivity.create).toHaveBeenCalled();
  });

  it('create: menolak categoryId yang tidak valid (BadRequest)', async () => {
    mockPrisma.documentCategory.findFirst.mockResolvedValue(null);

    await expect(
      service.create('t1', 'u1', { title: 'X', categoryId: 'cat-missing' }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.document.create).not.toHaveBeenCalled();
  });

  it('findById: melempar NotFoundException bila dokumen tidak ada', async () => {
    mockPrisma.document.findFirst.mockResolvedValue(null);

    await expect(service.findById('t1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('findAll/findById: selalu memfilter tenantId (tenant-scoping)', async () => {
    mockPrisma.document.findMany.mockResolvedValue([]);
    mockPrisma.document.findFirst.mockResolvedValue({ id: 'doc1', tenantId: 't1' });

    await service.findAll('t1', 'u1', {});
    expect(mockPrisma.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: 't1', deletedAt: null }),
      }),
    );

    await service.findById('t1', 'doc1');
    expect(mockPrisma.document.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'doc1', tenantId: 't1' }),
      }),
    );
  });

  it('update: perubahan konten membuat versi baru (version + 1)', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({
      id: 'doc1',
      tenantId: 't1',
      version: 1,
      title: 'SOP Cuti',
      content: 'konten lama',
    });
    mockPrisma.documentVersion.create.mockResolvedValue({ id: 'v2', version: 2 });
    mockPrisma.document.update.mockResolvedValue({ id: 'doc1', version: 2 });
    mockPrisma.documentActivity.create.mockResolvedValue({ id: 'act2' });

    const result = await service.update('t1', 'doc1', 'u1', { content: 'konten baru' });

    expect(mockPrisma.documentVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ documentId: 'doc1', version: 2 }),
      }),
    );
    expect(mockPrisma.document.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'doc1' },
        data: expect.objectContaining({ version: 2 }),
      }),
    );
    expect(result).toMatchObject({ id: 'doc1', version: 2 });
  });

  it('delete: soft-delete (deletedAt) + activity', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({ id: 'doc1', tenantId: 't1' });
    mockPrisma.document.update.mockResolvedValue({ id: 'doc1' });
    mockPrisma.documentActivity.create.mockResolvedValue({ id: 'act3' });

    const result = await service.delete('t1', 'doc1', 'u1');

    expect(result).toEqual({ deleted: true });
    expect(mockPrisma.document.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'doc1' },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      }),
    );
    expect(mockPrisma.documentActivity.create).toHaveBeenCalled();
  });

  it('delete: melempar NotFoundException bila dokumen beda tenant', async () => {
    mockPrisma.document.findFirst.mockResolvedValue(null);

    await expect(service.delete('other-tenant', 'doc1', 'u1')).rejects.toThrow(NotFoundException);
    expect(mockPrisma.document.update).not.toHaveBeenCalled();
  });

  // ---------- Template Variables ----------

  it('getTemplateVariables: mengembalikan variabel template diurutkan sortOrder', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({ id: 'tpl1', tenantId: 't1' });
    mockPrisma.documentTemplateVariable.findMany.mockResolvedValue([
      { id: 'v1', name: 'employee_name', label: 'Nama', sortOrder: 1 },
      { id: 'v2', name: 'company_name', label: 'Perusahaan', sortOrder: 2 },
    ]);

    const result = await service.getTemplateVariables('t1', 'tpl1');

    expect(result).toHaveLength(2);
    expect(mockPrisma.documentTemplateVariable.findMany).toHaveBeenCalledWith({
      where: { documentId: 'tpl1' },
      orderBy: { sortOrder: 'asc' },
    });
  });

  it('createTemplateVariable: menolak jika bukan template', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({ id: 'doc1', tenantId: 't1', isTemplate: false });

    await expect(
      service.createTemplateVariable('t1', 'doc1', 'u1', {
        name: 'employee_name', label: 'Nama', type: 'TEXT',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('createTemplateVariable: berhasil membuat variabel baru', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({ id: 'tpl1', tenantId: 't1', isTemplate: true });
    mockPrisma.documentTemplateVariable.create.mockResolvedValue({ id: 'v1' });

    const result = await service.createTemplateVariable('t1', 'tpl1', 'u1', {
      name: 'employee_name', label: 'Nama Karyawan', type: 'TEXT',
    });

    expect(result).toEqual({ id: 'v1' });
    expect(mockPrisma.documentTemplateVariable.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: 't1', documentId: 'tpl1', name: 'employee_name', label: 'Nama Karyawan', type: 'TEXT',
      }),
    });
  });

  it('updateTemplateVariable: melempar NotFoundException bila variable beda tenant', async () => {
    mockPrisma.documentTemplateVariable.findFirst.mockResolvedValue({
      id: 'v1', documentId: 'tpl1', document: { tenantId: 'other-tenant' },
    });

    await expect(
      service.updateTemplateVariable('t1', 'tpl1', 'v1', { name: 'new_name' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('updateTemplateVariable: berhasil memperbarui variabel', async () => {
    mockPrisma.documentTemplateVariable.findFirst.mockResolvedValue({
      id: 'v1', documentId: 'tpl1', document: { tenantId: 't1' },
      name: 'old_name', label: 'Old Label', type: 'TEXT', description: null, isRequired: false, defaultValue: null, sortOrder: 0,
    });
    mockPrisma.documentTemplateVariable.update.mockResolvedValue({ id: 'v1' });

    const result = await service.updateTemplateVariable('t1', 'tpl1', 'v1', {
      name: 'new_name', label: 'New Label',
    });

    expect(result).toEqual({ id: 'v1' });
    expect(mockPrisma.documentTemplateVariable.update).toHaveBeenCalledWith({
      where: { id: 'v1' },
      data: expect.objectContaining({ name: 'new_name', label: 'New Label' }),
    });
  });

  it('deleteTemplateVariable: berhasil menghapus variabel', async () => {
    mockPrisma.documentTemplateVariable.findFirst.mockResolvedValue({
      id: 'v1', documentId: 'tpl1', document: { tenantId: 't1' },
    });
    mockPrisma.documentTemplateVariable.delete.mockResolvedValue({ id: 'v1' });

    const result = await service.deleteTemplateVariable('t1', 'tpl1', 'v1');

    expect(result).toEqual({ deleted: true });
    expect(mockPrisma.documentTemplateVariable.delete).toHaveBeenCalledWith({ where: { id: 'v1' } });
  });

  // ---------- Preview & Generate ----------

  it('previewTemplate: render content dengan variable values', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({
      id: 'tpl1', tenantId: 't1', isTemplate: true,
      title: 'Surat Keterangan',
      content: 'Halo {{employee_name}}, selamat bekerja di {{company_name}}.',
      templateVariables: [
        { name: 'employee_name', label: 'Nama', isRequired: true, defaultValue: null },
        { name: 'company_name', label: 'Perusahaan', isRequired: false, defaultValue: 'PT Contoh' },
      ],
    });

    const result = await service.previewTemplate('t1', 'tpl1', 'u1', {
      variableValues: { employee_name: 'Budi' },
    });

    expect(result.renderedContent).toBe('Halo Budi, selamat bekerja di PT Contoh.');
    expect(result.missingVariables).toEqual([]);
  });

  it('previewTemplate: menampilkan missing variables yang wajib', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({
      id: 'tpl1', tenantId: 't1', isTemplate: true,
      title: 'Surat',
      content: 'Halo {{employee_name}}.',
      templateVariables: [
        { name: 'employee_name', label: 'Nama', isRequired: true, defaultValue: null },
      ],
    });

    const result = await service.previewTemplate('t1', 'tpl1', 'u1', { variableValues: {} });

    expect(result.missingVariables).toEqual(['employee_name']);
  });

  it('generateFromTemplate: berhasil generate dokumen untuk karyawan', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({
      id: 'tpl1', tenantId: 't1', isTemplate: true,
      title: 'Surat Keterangan',
      content: 'Halo {{employee_name}}.',
      categoryId: null, departmentId: null, accessLevel: 'TENANT', tags: [],
      templateVariables: [{ name: 'employee_name', label: 'Nama', isRequired: true, defaultValue: null }],
    });
    mockPrisma.employee.findFirst.mockResolvedValue({ id: 'emp1', tenantId: 't1', fullName: 'Budi' });
    mockPrisma.documentGeneration.create.mockResolvedValue({ id: 'gen1' });
    mockPrisma.document.create.mockResolvedValue({ id: 'doc-gen1' });
    mockPrisma.employeeDocument.create.mockResolvedValue({ id: 'ed1' });
    mockPrisma.documentActivity.create.mockResolvedValue({ id: 'act1' });
    mockPrisma.documentGeneration.update.mockResolvedValue({ id: 'gen1' });

    const result = await service.generateFromTemplate('t1', 'tpl1', 'u1', {
      employeeId: 'emp1', variableValues: { employee_name: 'Budi' },
    });

    expect(result.status).toBe('COMPLETED');
    expect(result.documentId).toBe('doc-gen1');
    expect(mockPrisma.document.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: 'Surat Keterangan - Budi',
        content: 'Halo Budi.',
        isTemplate: false,
        templateId: 'tpl1',
      }),
    });
  });

  it('generateFromTemplate: menolak bila variable wajib hilang', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({
      id: 'tpl1', tenantId: 't1', isTemplate: true,
      content: 'Halo {{employee_name}}.',
      templateVariables: [{ name: 'employee_name', label: 'Nama', isRequired: true, defaultValue: null }],
    });

    await expect(
      service.generateFromTemplate('t1', 'tpl1', 'u1', { employeeId: 'emp1', variableValues: {} }),
    ).rejects.toThrow(BadRequestException);
  });

  it('bulkGenerateFromTemplate: generate untuk banyak karyawan', async () => {
    mockPrisma.document.findFirst.mockResolvedValue({
      id: 'tpl1', tenantId: 't1', isTemplate: true,
      title: 'Surat', content: 'Halo {{employee_name}}.',
      categoryId: null, departmentId: null, accessLevel: 'TENANT', tags: [],
      templateVariables: [{ name: 'employee_name', label: 'Nama', isRequired: false, defaultValue: 'Karyawan' }],
    });
    mockPrisma.employee.findFirst
      .mockResolvedValueOnce({ id: 'emp1', tenantId: 't1', fullName: 'Budi' })
      .mockResolvedValueOnce({ id: 'emp2', tenantId: 't1', fullName: 'Siti' });
    mockPrisma.documentGeneration.create.mockResolvedValue({ id: 'gen1' });
    mockPrisma.documentGeneration.update.mockResolvedValue({ id: 'gen1' });
    mockPrisma.document.create.mockResolvedValue({ id: 'doc-gen1' });
    mockPrisma.employeeDocument.create.mockResolvedValue({ id: 'ed1' });
    mockPrisma.documentActivity.create.mockResolvedValue({ id: 'act1' });

    const result = await service.bulkGenerateFromTemplate('t1', 'tpl1', 'u1', {
      employeeIds: ['emp1', 'emp2'],
    });

    expect(result.results).toHaveLength(2);
    expect(result.results.every((r: any) => r.status === 'COMPLETED')).toBe(true);
  });
});
