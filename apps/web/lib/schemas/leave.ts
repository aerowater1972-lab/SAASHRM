import { z } from 'zod';

export const leaveRequestSchema = z
  .object({
    leaveTypeId: z.string().uuid('Tipe cuti wajib dipilih'),
    startDate: z.string().min(1, 'Tanggal mulai wajib diisi'),
    endDate: z.string().min(1, 'Tanggal selesai wajib diisi'),
    reason: z.string().min(1, 'Alasan cuti wajib diisi'),
    documentUrl: z.string().optional(),
    isUrgent: z.boolean().optional(),
    // P2(h): slot setengah hari — hanya valid pada rentang satu hari & totalDays 0.5.
    halfDaySlot: z.enum(['AM', 'PM']).optional(),
    // P2(h2): cuti per-jam 1-8 — satu tanggal; totalDays = jam/8 (server menghitung ulang).
    hoursRequested: z.number().int().min(1).max(8).optional(),
    // P2(h): jumlah hari (0.5 untuk setengah hari); kosong = dihitung server.
    totalDays: z.number().min(0.13).max(365).optional(),
  })
  .refine((d) => !d.halfDaySlot || d.startDate === d.endDate, {
    message: 'Setengah hari hanya berlaku untuk satu tanggal',
    path: ['halfDaySlot'],
  })
  .refine((d) => !d.halfDaySlot || d.totalDays === 0.5, {
    message: 'Setengah hari harus totalDays 0.5',
    path: ['totalDays'],
  })
  .refine((d) => !d.halfDaySlot || !d.hoursRequested, {
    message: 'Setengah hari tidak dapat digabung dengan cuti per-jam',
    path: ['hoursRequested'],
  })
  .refine((d) => !d.hoursRequested || d.startDate === d.endDate, {
    message: 'Cuti per-jam hanya berlaku untuk satu tanggal',
    path: ['hoursRequested'],
  });
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;

export const leaveTypeSchema = z.object({
  name: z.string().min(1, 'Nama tipe cuti wajib diisi'),
  code: z.string().min(1, 'Kode tipe cuti wajib diisi'),
  description: z.string().optional(),
  isPaid: z.boolean().optional(),
  allowNegativeBalance: z.boolean().optional(),
  maxConsecutiveDays: z.number().int().min(1).optional(),
  requiresDocument: z.boolean().optional(),
  carryForwardLimit: z.number().int().min(0).optional(),
  carryForwardExpiry: z.string().optional(),
  genderRestriction: z.enum(['MALE', 'FEMALE']).optional(),
  minServiceMonths: z.number().int().min(0).optional(),
  isBalanceDeducting: z.boolean().optional(),
  sameDayApproval: z.boolean().optional(),
  isUnionActivity: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;
