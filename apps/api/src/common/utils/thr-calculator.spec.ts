import { calculateTHR, THRInput, THRResult } from './thr-calculator';

describe('Kalkulator THR', () => {
  describe('calculateTHR', () => {
    it('Menghitung THR untuk gaji 5 juta tanpa cuti', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: 0,
        bonusTahunan: 0,
      };
      const result: THRResult = calculateTHR(input);
      expect(result.totalTHR).toBe(5000000); // 1 bulan gaji
      expect(result.komponenTHR.thrGaji).toBe(5000000);
      expect(result.komponenTHR.thrCuti).toBe(0);
      expect(result.komponenTHR.thrBonus).toBe(0);
      expect(result.disclaimer).toContain('Oktober 2025');
    });

    it('Menghitung THR untuk gaji 5 juta dengan 2 bulan cuti', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: 2,
        bonusTahunan: 0,
      };
      const result: THRResult = calculateTHR(input);
      expect(result.totalTHR).toBe(5000000 + (5000000 / 12) * 2);
      expect(result.komponenTHR.thrGaji).toBe(5000000);
      expect(result.komponenTHR.thrCuti).toBe((5000000 / 12) * 2);
      expect(result.komponenTHR.thrBonus).toBe(0);
    });

    it('Menghitung THR dengan bonus tahunan', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: 0,
        bonusTahunan: 1000000,
      };
      const result: THRResult = calculateTHR(input);
      expect(result.totalTHR).toBe(5000000 + 1000000);
      expect(result.komponenTHR.thrGaji).toBe(5000000);
      expect(result.komponenTHR.thrCuti).toBe(0);
      expect(result.komponenTHR.thrBonus).toBe(1000000);
    });

    it('Menghitung THR lengkap (gaji + cuti + bonus)', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: 1,
        bonusTahunan: 500000,
      };
      const result: THRResult = calculateTHR(input);
      expect(result.totalTHR).toBe(5000000 + (5000000 / 12) * 1 + 500000);
      expect(result.komponenTHR.thrGaji).toBe(5000000);
      expect(result.komponenTHR.thrCuti).toBe((5000000 / 12) * 1);
      expect(result.komponenTHR.thrBonus).toBe(500000);
    });

    it('Menolak input gaji negatif', () => {
      const input: THRInput = {
        gajiBulanan: -1000000,
        bulanCuti: 0,
        bonusTahunan: 0,
      };
      expect(() => calculateTHR(input)).toThrow('Input tidak valid');
    });

    it('Menolak input bulan cuti negatif', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: -1,
        bonusTahunan: 0,
      };
      expect(() => calculateTHR(input)).toThrow('Input tidak valid');
    });

    it('Menolak input bulan cuti lebih dari 12', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: 13,
        bonusTahunan: 0,
      };
      expect(() => calculateTHR(input)).toThrow('Input tidak valid');
    });

    it('Menolak input bonus negatif', () => {
      const input: THRInput = {
        gajiBulanan: 5000000,
        bulanCuti: 0,
        bonusTahunan: -100000,
      };
      expect(() => calculateTHR(input)).toThrow('Input tidak valid');
    });
  });
});