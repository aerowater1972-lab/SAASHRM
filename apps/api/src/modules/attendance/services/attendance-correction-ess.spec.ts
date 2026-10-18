import { AttendanceService } from './attendance.service';

describe('AttendanceService.findCorrectionsByRequester (GAP Talenta Mobile)', () => {
  it('mengembalikan koreksi milik requester, tenant-scoped, terbaru dulu, max 30', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const config = { get: () => 0 } as any;
    const svc = new AttendanceService(
      { attendanceCorrection: { findMany } } as any,
      config, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    );
    await svc.findCorrectionsByRequester('t1', 'emp-1');
    expect(findMany).toHaveBeenCalledWith({
      where: { requestedBy: 'emp-1', attendance: { tenantId: 't1' } },
      include: { attendance: { select: { id: true, date: true, status: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  });
});
