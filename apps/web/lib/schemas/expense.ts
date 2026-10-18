import { z } from 'zod';

export const loanSchema = z.object({
  amount: z.number().min(1, 'Jumlah pinjaman wajib diisi'),
  installmentCount: z.number().min(1, 'Jumlah cicilan wajib diisi'),
  purpose: z.string().optional(),
  startDeductionFrom: z.string().optional(),
  notes: z.string().optional(),
});
export type LoanInput = z.infer<typeof loanSchema>;

const expenseClaimItemSchema = z.object({
  category: z.string().min(1, 'Kategori wajib dipilih'),
  description: z.string().min(1, 'Deskripsi item wajib diisi'),
  amount: z.number(),
  date: z.string().min(1, 'Tanggal wajib diisi'),
  receiptUrl: z.string().url().optional(),
});
export const expenseClaimItemSchemaWithReceipt = expenseClaimItemSchema;

export const expenseClaimSchema = z.object({
  title: z.string().min(1, 'Judul wajib diisi'),
  description: z.string().optional(),
  items: z.array(expenseClaimItemSchema).min(1, 'Minimal satu item pengeluaran diperlukan'),
  receiptUrls: z.array(z.string().url()).optional(),
  departmentId: z.string().uuid().optional(),
  entityId: z.string().uuid().optional(),
  paymentMethod: z.enum(['BANK_TRANSFER', 'VOUCHER', 'CASH', 'OTHER']).optional(),
  paymentReference: z.string().min(1).optional(),
  transferToBank: z.string().min(1).optional(),
  depositorName: z.string().min(1).optional(),
  transferDate: z.string().min(1).optional(),
});
export type ExpenseClaimInput = z.infer<typeof expenseClaimSchema>;
