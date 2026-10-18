import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TaxService } from './tax.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { EmployeeService } from '@modules/employee/services/employee.service';

/**
 * TaxService.calculateDaily — TER HARIAN PP 58/2023 jo. PMK 168/2023.
 * - s.d. Rp450rb -> 0% ; >Rp450rb–Rp2,5jt -> 0,5% ;
 *   >Rp2,5jt -> tarif Pasal 17 x (50% x bruto sehari).
 * Contoh DJP: Rp4,5jt/10 hari = Rp450rb/hari -> 0 ;
 * Rp500rb/hari -> Rp2.500 ; Rp3jt/hari -> 5% x 50% x 3jt = Rp75.000.
 */
describe('TaxService - calculateDaily (TER harian)', () => {
  let service: TaxService;

  const mockPrisma = {
    taxConfig: { findFirst: jest.fn() },
    payrollPeriod: { findFirst: jest.fn() },
  };
  const mockEmployeeService = { findById: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TaxService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmployeeService, useValue: mockEmployeeService },
      ],
    }).compile();

    service = module.get<TaxService>(TaxService);
  });

  afterEach(() => jest.clearAllMocks());

  it('contoh DJP: Rp450rb/hari (Rp4,5jt : 10 hari) -> 0', async () => {
    const r = await service.calculateDaily('t1', { dailyGross: 450_000, workDays: 10 });
    expect(r.method).toBe('TER_DAILY');
    expect(r.layer).toBe('ZERO');
    expect(r.taxPerDay).toBe(0);
    expect(r.tax).toBe(0);
    expect(r.totalGross).toBe(4_500_000);
  });

  it('batas bawah: Rp450.001/hari -> 0,5% dibulatkan 2 desimal = Rp2.250,01', async () => {
    const r = await service.calculateDaily('t1', { dailyGross: 450_001 });
    expect(r.layer).toBe('MID');
    expect(r.ratePercent).toBe(0.5);
    expect(r.taxPerDay).toBe(2250.01);
  });

  it('contoh PMK 168: Rp500rb/hari -> Rp2.500/hari x 20 hari = Rp50.000', async () => {
    const r = await service.calculateDaily('t1', { dailyGross: 500_000, workDays: 20 });
    expect(r.layer).toBe('MID');
    expect(r.taxPerDay).toBe(2500);
    expect(r.tax).toBe(50_000);
    expect(r.totalGross).toBe(10_000_000);
  });

  it('batas atas: Rp2,5jt/hari masih TER 0,5% = Rp12.500', async () => {
    const r = await service.calculateDaily('t1', { dailyGross: 2_500_000 });
    expect(r.layer).toBe('MID');
    expect(r.taxPerDay).toBe(12_500);
  });

  it('contoh DJP: Rp3jt/hari -> 5% x 50% x 3jt = Rp75.000', async () => {
    const r = await service.calculateDaily('t1', { dailyGross: 3_000_000 });
    expect(r.layer).toBe('OVER_LIMIT');
    expect(r.dpp).toBe(1_500_000);
    expect(r.taxPerDay).toBe(75_000);
  });

  it('tanpa NPWP: +20% (Rp500rb/hari -> Rp3.000/hari)', async () => {
    const r = await service.calculateDaily('t1', { dailyGross: 500_000, withoutNpwp: true });
    expect(r.taxPerDay).toBe(3000);
    expect(r.withoutNpwp).toBe(true);
  });

  it('mengambil nama karyawan bila employeeId diisi', async () => {
    mockEmployeeService.findById.mockResolvedValue({ id: 'e1', fullName: 'Lepas' });
    const r = await service.calculateDaily('t1', { employeeId: 'e1', dailyGross: 500_000 });
    expect(r.employeeName).toBe('Lepas');
  });

  it('menolak dailyGross/workDays tidak valid', async () => {
    await expect(service.calculateDaily('t1', { dailyGross: 0 })).rejects.toThrow(BadRequestException);
    await expect(service.calculateDaily('t1', { dailyGross: -5 })).rejects.toThrow(BadRequestException);
    await expect(service.calculateDaily('t1', { dailyGross: 500_000, workDays: 0 })).rejects.toThrow(BadRequestException);
    await expect(service.calculateDaily('t1', { dailyGross: 500_000, workDays: 32 })).rejects.toThrow(BadRequestException);
  });
});
