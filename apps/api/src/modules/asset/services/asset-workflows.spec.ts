import { Test, TestingModule } from '@nestjs/testing';
import { AssetRequestService } from './asset-request.service';
import { AssetTransferService } from './asset-transfer.service';
import { AssetDisposalService } from './asset-disposal.service';
import { PrismaService } from '@common/prisma/prisma.service';

describe('Asset workflows - request / transfer / disposal', () => {
  let requestService: AssetRequestService;
  let transferService: AssetTransferService;
  let disposalService: AssetDisposalService;

  const mockPrisma: any = {
    asset: { findFirst: jest.fn(), update: jest.fn() },
    assetAssignment: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    assetRequest: {
      create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(),
      update: jest.fn(), delete: jest.fn(),
    },
    assetTransfer: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    assetDisposal: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    employee: { findFirst: jest.fn() },
    $transaction: jest.fn().mockResolvedValue([]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssetRequestService,
        AssetTransferService,
        AssetDisposalService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    requestService = module.get<AssetRequestService>(AssetRequestService);
    transferService = module.get<AssetTransferService>(AssetTransferService);
    disposalService = module.get<AssetDisposalService>(AssetDisposalService);
  });

  afterEach(() => jest.clearAllMocks());

  const pendingRequest = (over: any = {}) => ({
    id: 'r1', tenantId: 't1', requesterId: 'e1', status: 'PENDING', ...over,
  });
  const transferRec = (over: any = {}) => ({
    id: 'tr1', tenantId: 't1', assetId: 'a1', fromEmployeeId: 'e1', toEmployeeId: 'e2',
    requestedBy: 'e1', status: 'PENDING', ...over,
  });
  const disposalRec = (over: any = {}) => ({
    id: 'd1', tenantId: 't1', assetId: 'a1', requestedBy: 'hr1', status: 'PENDING', ...over,
  });
  const asset = (over: any = {}) => ({
    id: 'a1', tenantId: 't1', name: 'Laptop', status: 'AVAILABLE', deletedAt: null, ...over,
  });

  // ---------- Permintaan (requisition) ----------

  it('create gagal jika pengguna tidak terhubung ke karyawan', async () => {
    await expect(
      requestService.create('t1', null as any, { assetCategory: 'LAPTOP', title: 'Laptop baru' } as any),
    ).rejects.toThrow('tidak terhubung');
    expect(mockPrisma.assetRequest.create).not.toHaveBeenCalled();
  });

  it('create menyimpan permintaan PENDING dengan jumlah default 1', async () => {
    mockPrisma.assetRequest.create.mockImplementation((args: any) => Promise.resolve({ id: 'r1', ...args.data }));
    const created: any = await requestService.create('t1', 'e1', {
      assetCategory: 'LAPTOP', title: 'Laptop baru',
    } as any);
    expect(mockPrisma.assetRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'PENDING', quantity: 1, requesterId: 'e1' }),
      }),
    );
    expect(created.status).toBe('PENDING');
  });

  it('approve mengubah PENDING → APPROVED dan mencatat approver', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.assetRequest.update.mockImplementation((args: any) => Promise.resolve(args.data));
    await requestService.approve('t1', 'r1', 'hr1');
    expect(mockPrisma.assetRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'APPROVED', approvedBy: 'hr1', approvedAt: expect.any(Date) }),
      }),
    );
  });

  it('approve menolak permintaan yang bukan PENDING', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest({ status: 'APPROVED' }));
    await expect(requestService.approve('t1', 'r1', 'hr1')).rejects.toThrow('PENDING');
    expect(mockPrisma.assetRequest.update).not.toHaveBeenCalled();
  });

  it('reject mengubah PENDING → REJECTED', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.assetRequest.update.mockImplementation((args: any) => Promise.resolve(args.data));
    await requestService.reject('t1', 'r1', 'hr1');
    expect(mockPrisma.assetRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED', approvedBy: 'hr1' }) }),
    );
  });

  it('fulfill mengalokasikan aset AVAILABLE ke pemohon lalu menutup permintaan (COMPLETED)', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'AVAILABLE' }));
    mockPrisma.assetAssignment.create.mockResolvedValue({});
    mockPrisma.asset.update.mockResolvedValue({});
    mockPrisma.assetRequest.update.mockResolvedValue({});
    await requestService.fulfill('t1', 'r1', 'hr1', { assetId: 'a1', notes: 'Serah terima' });
    expect(mockPrisma.assetAssignment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ assetId: 'a1', employeeId: 'e1' }) }),
    );
    expect(mockPrisma.asset.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a1' }, data: { status: 'ASSIGNED' } }),
    );
    expect(mockPrisma.assetRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED', assignedAssetId: 'a1', fulfilledAt: expect.any(Date) }),
      }),
    );
  });

  it('fulfill menolak aset yang tidak tersedia', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'ASSIGNED' }));
    await expect(requestService.fulfill('t1', 'r1', 'hr1', { assetId: 'a1' })).rejects.toThrow('tidak tersedia');
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('fulfill menolak aset yang tidak ada', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.asset.findFirst.mockResolvedValue(null);
    await expect(requestService.fulfill('t1', 'r1', 'hr1', { assetId: 'nope' })).rejects.toThrow('tidak ditemukan');
  });

  it('cancel hanya untuk PENDING', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.assetRequest.update.mockImplementation((args: any) => Promise.resolve(args.data));
    await requestService.cancel('t1', 'r1');
    expect(mockPrisma.assetRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'CANCELLED' } }),
    );

    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest({ status: 'COMPLETED' }));
    await expect(requestService.cancel('t1', 'r1')).rejects.toThrow('PENDING');
  });

  it('remove hanya menghapus permintaan PENDING', async () => {
    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest());
    mockPrisma.assetRequest.delete.mockResolvedValue({});
    const res: any = await requestService.remove('t1', 'r1');
    expect(res.success).toBe(true);
    expect(mockPrisma.assetRequest.delete).toHaveBeenCalledWith({ where: { id: 'r1' } });

    mockPrisma.assetRequest.findFirst.mockResolvedValue(pendingRequest({ status: 'APPROVED' }));
    await expect(requestService.remove('t1', 'r1')).rejects.toThrow('PENDING');
  });

  // ---------- Mutasi (transfer) ----------

  it('create menurunkan pemegang asal dari penugasan aktif', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'ASSIGNED' }));
    mockPrisma.assetAssignment.findFirst.mockResolvedValue({ id: 'as1', employeeId: 'e1', returnedAt: null });
    mockPrisma.employee.findFirst.mockResolvedValue({ id: 'e2' });
    mockPrisma.assetTransfer.create.mockImplementation((args: any) => Promise.resolve({ id: 'tr1', ...args.data }));
    const created: any = await transferService.create('t1', 'hr1', {
      assetId: 'a1', toEmployeeId: 'e2', reason: 'Pindah divisi',
    } as any);
    expect(mockPrisma.assetTransfer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PENDING', fromEmployeeId: 'e1', toEmployeeId: 'e2', requestedBy: 'hr1',
        }),
      }),
    );
    expect(created.status).toBe('PENDING');
  });

  it('create menolak mutasi ke pemegang yang sama', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'ASSIGNED' }));
    mockPrisma.assetAssignment.findFirst.mockResolvedValue({ id: 'as1', employeeId: 'e1', returnedAt: null });
    mockPrisma.employee.findFirst.mockResolvedValue({ id: 'e1' });
    await expect(
      transferService.create('t1', 'hr1', { assetId: 'a1', toEmployeeId: 'e1' } as any),
    ).rejects.toThrow('sudah dipegang');
  });

  it('create menolak aset RETIRED/LOST', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'RETIRED' }));
    await expect(
      transferService.create('t1', 'hr1', { assetId: 'a1', toEmployeeId: 'e2' } as any),
    ).rejects.toThrow('tidak dapat dipindahkan');
  });

  it('approve memindahkan: tutup penugasan lama, buka penugasan baru, aset ASSIGNED', async () => {
    mockPrisma.assetTransfer.findFirst.mockResolvedValue(transferRec());
    mockPrisma.assetAssignment.findFirst.mockResolvedValue({ id: 'as1', employeeId: 'e1', returnedAt: null });
    mockPrisma.assetAssignment.update.mockResolvedValue({});
    mockPrisma.assetAssignment.create.mockResolvedValue({});
    mockPrisma.asset.update.mockResolvedValue({});
    mockPrisma.assetTransfer.update.mockResolvedValue({});
    await transferService.approve('t1', 'tr1', 'hr1');
    expect(mockPrisma.assetAssignment.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'as1' }, data: expect.objectContaining({ returnedAt: expect.any(Date) }) }),
    );
    expect(mockPrisma.assetAssignment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ assetId: 'a1', employeeId: 'e2' }) }),
    );
    expect(mockPrisma.asset.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a1' }, data: { status: 'ASSIGNED' } }),
    );
    expect(mockPrisma.assetTransfer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'APPROVED', approvedBy: 'hr1', approvedAt: expect.any(Date), transferredAt: expect.any(Date),
        }),
      }),
    );
  });

  it('approve ke stok (tanpa pemegang) mengembalikan aset ke AVAILABLE', async () => {
    mockPrisma.assetTransfer.findFirst.mockResolvedValue(transferRec({ toEmployeeId: null }));
    mockPrisma.assetAssignment.findFirst.mockResolvedValue({ id: 'as1', employeeId: 'e1', returnedAt: null });
    mockPrisma.assetAssignment.update.mockResolvedValue({});
    mockPrisma.asset.update.mockResolvedValue({});
    mockPrisma.assetTransfer.update.mockResolvedValue({});
    await transferService.approve('t1', 'tr1', 'hr1');
    expect(mockPrisma.assetAssignment.create).not.toHaveBeenCalled();
    expect(mockPrisma.asset.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a1' }, data: { status: 'AVAILABLE' } }),
    );
  });

  it('reject mengubah PENDING → REJECTED', async () => {
    mockPrisma.assetTransfer.findFirst.mockResolvedValue(transferRec());
    mockPrisma.assetTransfer.update.mockImplementation((args: any) => Promise.resolve(args.data));
    await transferService.reject('t1', 'tr1', 'hr1');
    expect(mockPrisma.assetTransfer.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED', approvedBy: 'hr1' }) }),
    );
  });

  // ---------- Penghapusan (disposal) ----------

  it('create menolak aset yang sudah RETIRED', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'RETIRED' }));
    await expect(
      disposalService.create('t1', 'hr1', {
        assetId: 'a1', disposalDate: '2026-10-20', reason: 'Rusak berat',
      } as any),
    ).rejects.toThrow('sudah dipensiunkan');
  });

  it('create menolak duplikat penghapusan PENDING untuk aset sama', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'ASSIGNED' }));
    mockPrisma.assetDisposal.findFirst.mockResolvedValue({ id: 'd-old', status: 'PENDING' });
    await expect(
      disposalService.create('t1', 'hr1', {
        assetId: 'a1', disposalDate: '2026-10-20', reason: 'Rusak berat',
      } as any),
    ).rejects.toThrow('berjalan');
  });

  it('create menyimpan penghapusan PENDING dengan tanggal dikonversi ke Date', async () => {
    mockPrisma.asset.findFirst.mockResolvedValue(asset({ status: 'ASSIGNED' }));
    mockPrisma.assetDisposal.findFirst.mockResolvedValue(null);
    mockPrisma.assetDisposal.create.mockImplementation((args: any) => Promise.resolve({ id: 'd1', ...args.data }));
    const created: any = await disposalService.create('t1', 'hr1', {
      assetId: 'a1', disposalDate: '2026-10-20', reason: 'Rusak berat', saleAmount: 500_000,
    } as any);
    expect(mockPrisma.assetDisposal.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PENDING', disposalDate: expect.any(Date), saleAmount: 500_000, requestedBy: 'hr1',
        }),
      }),
    );
    expect(created.status).toBe('PENDING');
  });

  it('approve: tutup penugasan berjalan, aset RETIRED, permintaan APPROVED', async () => {
    mockPrisma.assetDisposal.findFirst.mockResolvedValue(disposalRec());
    mockPrisma.assetAssignment.findFirst.mockResolvedValue({ id: 'as1', employeeId: 'e1', returnedAt: null });
    mockPrisma.assetAssignment.update.mockResolvedValue({});
    mockPrisma.asset.update.mockResolvedValue({});
    mockPrisma.assetDisposal.update.mockResolvedValue({});
    await disposalService.approve('t1', 'd1', 'hr1');
    expect(mockPrisma.assetAssignment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'as1' },
        data: expect.objectContaining({ returnedAt: expect.any(Date), conditionOnReturn: 'DECOMMISSIONED' }),
      }),
    );
    expect(mockPrisma.asset.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a1' }, data: { status: 'RETIRED' } }),
    );
    expect(mockPrisma.assetDisposal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'APPROVED', approvedBy: 'hr1', approvedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('approve menolak penghapusan yang bukan PENDING', async () => {
    mockPrisma.assetDisposal.findFirst.mockResolvedValue(disposalRec({ status: 'REJECTED' }));
    await expect(disposalService.approve('t1', 'd1', 'hr1')).rejects.toThrow('PENDING');
    expect(mockPrisma.asset.update).not.toHaveBeenCalled();
  });

  it('cancel mengubah PENDING → CANCELLED', async () => {
    mockPrisma.assetDisposal.findFirst.mockResolvedValue(disposalRec());
    mockPrisma.assetDisposal.update.mockImplementation((args: any) => Promise.resolve(args.data));
    await disposalService.cancel('t1', 'd1');
    expect(mockPrisma.assetDisposal.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'CANCELLED' } }),
    );
  });
});
