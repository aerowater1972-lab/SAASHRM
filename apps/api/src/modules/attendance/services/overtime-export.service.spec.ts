import { Test, TestingModule } from '@nestjs/testing';
import { OvertimeService } from './overtime.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';

const mockPrisma = {
  overtimeRecord: { findMany: jest.fn() },
};

describe('OvertimeService.exportRecordsCsv', () => {
  let service: OvertimeService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OvertimeService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: { get: () => 30 } },
        { provide: WorkflowEngineService, useValue: {} },
        { provide: EventBusService, useValue: {} },
      ],
    }).compile();
    service = module.get<OvertimeService>(OvertimeService);
    jest.clearAllMocks();
  });

  it('mendelegasikan filter ke findRecords dan memformat baris CSV', async () => {
    mockPrisma.overtimeRecord.findMany.mockResolvedValue([
      {
        id: 'r1',
        employeeId: 'emp-1',
        date: new Date('2026-03-02T00:00:00.000Z'),
        plannedMinutes: 120,
        actualMinutes: 120,
        payableMinutes: 180,
        dayType: 'HARI_KERJA',
        isPaid: true,
        isRetroactive: false,
        employee: { employeeId: 'EMP-1', fullName: 'Budi Santoso' },
      },
    ]);

    const csv = await service.exportRecordsCsv('t1', { startDate: '2026-03-01', endDate: '2026-03-31' });

    expect(mockPrisma.overtimeRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 't1',
          date: expect.objectContaining({}),
        }),
      }),
    );
    const [header, row] = csv.split('\n');
    expect(header).toContain('Lembur Dibayar (menit)');
    expect(row).toContain('2026-03-02');
    expect(row).toContain('EMP-1');
    expect(row).toContain('Budi Santoso');
    expect(row).toContain('180');
    expect(row).toContain('YA');
  });

  it('mengembalikan hanya header bila tidak ada rekaman', async () => {
    mockPrisma.overtimeRecord.findMany.mockResolvedValue([]);

    const csv = await service.exportRecordsCsv('t1', {});

    expect(csv.split('\n')).toHaveLength(1);
    expect(csv).toContain('Tanggal');
  });
});
