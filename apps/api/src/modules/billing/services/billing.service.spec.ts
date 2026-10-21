import { BillingService, BILLING_GRACE_DAYS } from './billing.service';
import { ForbiddenException } from '@nestjs/common';

type PrismaMock = {
  tenantSubscription: any;
  employee: any;
  tenantUsageSnapshot: any;
  employeeDocument: any;
  receiptAttachment: any;
};

function makePrisma(): PrismaMock {
  return {
    tenantSubscription: {
      count: jest.fn(),
      findFirst: jest.fn(),
    },
    employee: { count: jest.fn() },
    tenantUsageSnapshot: { findMany: jest.fn(), upsert: jest.fn() },
    employeeDocument: { findMany: jest.fn().mockResolvedValue([]) },
    receiptAttachment: { findMany: jest.fn().mockResolvedValue([]) },
  } as any;
}

const plan = (over: Partial<any> = {}) => ({
  id: 'plan-1',
  code: 'STANDARD',
  name: 'Standard',
  maxEmployees: 50,
  maxStorageMb: 5120,
  ...over,
});

function activeSub(over: Partial<any> = {}) {
  return {
    id: 'sub-1',
    status: 'ACTIVE',
    billingCycle: 'MONTHLY',
    currentPeriodEnd: new Date(Date.now() + 86_400_000),
    plan: plan(),
    ...over,
  };
}

describe('BillingService enforcement kuota', () => {
  let prisma: PrismaMock;
  let service: BillingService;

  beforeEach(() => {
    prisma = makePrisma();
    const notifications = { create: jest.fn().mockResolvedValue({}) };
    const mail = { sendMail: jest.fn().mockResolvedValue(undefined) };
    const pdfInvoice = { generateInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('')) };
    service = new BillingService(prisma as any, notifications as any, mail as any, pdfInvoice as any);
  });

  it('tenant tanpa langganan (grandfathered) tidak diblokir', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(0);
    await expect(service.assertEmployeeQuota('t1')).resolves.toBeUndefined();
  });

  it('tenant terkelola tanpa langganan efektif diblokir', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(null);
    await expect(service.assertEmployeeQuota('t1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('kuota karyawan terlampaui diblokir', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({ plan: plan({ maxEmployees: 10 }) }),
    );
    prisma.employee.count.mockResolvedValue(10);
    await expect(service.assertEmployeeQuota('t1')).rejects.toThrow(
      /Kuota karyawan/,
    );
  });

  it('kuota karyawan masih tersedia lolos', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({ plan: plan({ maxEmployees: 10 }) }),
    );
    prisma.employee.count.mockResolvedValue(9);
    await expect(service.assertEmployeeQuota('t1')).resolves.toBeUndefined();
  });

  it('paket unlimited tidak membatasi jumlah karyawan', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({ plan: plan({ maxEmployees: 0 }) }),
    );
    prisma.employee.count.mockResolvedValue(9999);
    await expect(service.assertEmployeeQuota('t1')).resolves.toBeUndefined();
  });

  it('langganan suspended membekukan akses', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({ status: 'SUSPENDED' }),
    );
    await expect(service.assertEmployeeQuota('t1')).rejects.toThrow(/dibekukan/);
  });

  it('kuota storage terlampaui diblokir', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({ plan: plan({ maxStorageMb: 100 }) }),
    );
    prisma.employeeDocument.findMany.mockResolvedValue([
      { fileSize: 99 * 1024 * 1024 },
    ]);
    await expect(
      service.assertStorageQuota('t1', 5 * 1024 * 1024),
    ).rejects.toThrow(/Kuota storage/);
  });

  it('storage unlimited tidak dibatasi', async () => {
    prisma.tenantSubscription.count.mockResolvedValue(1);
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({ plan: plan({ maxStorageMb: 0 }) }),
    );
    await expect(
      service.assertStorageQuota('t1', 900 * 1024 * 1024),
    ).resolves.toBeUndefined();
  });
});

describe('BillingService status efektif', () => {
  let prisma: PrismaMock;
  let service: BillingService;

  beforeEach(() => {
    prisma = makePrisma();
    const notifications = { create: jest.fn().mockResolvedValue({}) };
    const mail = { sendMail: jest.fn().mockResolvedValue(undefined) };
    const pdfInvoice = { generateInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('')) };
    service = new BillingService(prisma as any, notifications as any, mail as any, pdfInvoice as any);
  });

  it('trial yang sudah berakhir menjadi PAST_DUE', async () => {
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({
        status: 'TRIAL',
        trialEndsAt: new Date(Date.now() - 86_400_000),
        currentPeriodEnd: new Date(Date.now() - 86_400_000),
      }),
    );
    const sub = await service.getEffectiveSubscription('t1');
    expect(sub?.status).toBe('PAST_DUE');
  });

  it('past_due dalam masa graci tetap aktif', async () => {
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({
        status: 'PAST_DUE',
        currentPeriodEnd: new Date(
          Date.now() - (BILLING_GRACE_DAYS - 1) * 86_400_000,
        ),
      }),
    );
    const sub = await service.getEffectiveSubscription('t1');
    expect(sub?.status).toBe('PAST_DUE');
  });

  it('past_due lewat masa graci menjadi SUSPENDED', async () => {
    prisma.tenantSubscription.findFirst.mockResolvedValue(
      activeSub({
        status: 'PAST_DUE',
        currentPeriodEnd: new Date(
          Date.now() - (BILLING_GRACE_DAYS + 1) * 86_400_000,
        ),
      }),
    );
    const sub = await service.getEffectiveSubscription('t1');
    expect(sub?.status).toBe('SUSPENDED');
  });
});

