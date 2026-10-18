import { describe, expect, it } from 'vitest';
import {
  createAssetRequestSchema,
  createAssetTransferSchema,
  createAssetDisposalSchema,
  fulfillAssetRequestSchema,
} from './benefits';

describe('createAssetRequestSchema', () => {
  it('menerima pengajuan valid', () => {
    const result = createAssetRequestSchema.safeParse({
      assetCategory: 'LAPTOP',
      title: 'Laptop untuk karyawan baru',
      description: 'i5/16GB',
      reason: 'Karyawan baru',
      quantity: 2,
      notes: 'Prioritas Q4',
    });
    expect(result.success).toBe(true);
  });

  it('menolak judul kosong', () => {
    const result = createAssetRequestSchema.safeParse({ assetCategory: 'LAPTOP', title: '' });
    expect(result.success).toBe(false);
  });

  it('menolak kategori di luar enum AssetCategory', () => {
    const result = createAssetRequestSchema.safeParse({ assetCategory: 'ROCKET', title: 'X' });
    expect(result.success).toBe(false);
  });

  it('menolak jumlah kurang dari 1', () => {
    const result = createAssetRequestSchema.safeParse({
      assetCategory: 'PHONE',
      title: 'Ponsel',
      quantity: 0,
    });
    expect(result.success).toBe(false);
  });

  it('quantity bersifat opsional', () => {
    expect(createAssetRequestSchema.safeParse({ assetCategory: 'OTHER', title: 'Kabel' }).success).toBe(true);
  });
});

describe('fulfillAssetRequestSchema', () => {
  it('wajib memiliki assetId', () => {
    expect(fulfillAssetRequestSchema.safeParse({ assetId: '' }).success).toBe(false);
    expect(fulfillAssetRequestSchema.safeParse({ assetId: 'a1', notes: 'alokasi' }).success).toBe(true);
  });
});

describe('createAssetTransferSchema', () => {
  it('wajib assetId, toEmployeeId opsional', () => {
    expect(createAssetTransferSchema.safeParse({ assetId: '', reason: 'mutasi' }).success).toBe(false);
    expect(
      createAssetTransferSchema.safeParse({ assetId: 'a1', toEmployeeId: 'e1', reason: 'Mutasi divisi' }).success,
    ).toBe(true);
    expect(createAssetTransferSchema.safeParse({ assetId: 'a1' }).success).toBe(true);
  });
});

describe('createAssetDisposalSchema', () => {
  it('wajib assetId, tanggal, dan alasan', () => {
    expect(
      createAssetDisposalSchema.safeParse({ assetId: 'a1', disposalDate: '', reason: '' }).success,
    ).toBe(false);
    expect(
      createAssetDisposalSchema.safeParse({
        assetId: 'a1',
        disposalDate: '2026-11-01',
        reason: 'Rusak berat',
        saleAmount: 500000,
      }).success,
    ).toBe(true);
  });

  it('menolak nilai penjualan negatif', () => {
    expect(
      createAssetDisposalSchema.safeParse({
        assetId: 'a1',
        disposalDate: '2026-11-01',
        reason: 'Rusak',
        saleAmount: -1,
      }).success,
    ).toBe(false);
  });
});
