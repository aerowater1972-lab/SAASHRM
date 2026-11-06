import { calculatePPh21, PPh21Input, PPh21Result } from './pph21-calculator';

describe('Kalkulator PPh 21 (TER)', () => {
  describe('calculatePPh21', () => {
    it('Menghitung PPh 21 untuk gaji 5 juta, kawin, 2 anak', () => {
      const input: PPh21Input = {
        gajiBulanan: 5000000,
        tunjangan: 0,
        statusKawin: 'K',
        jumlahAnak: 2,
      };
      const result: PPh21Result = calculatePPh21(input);
      expect(result.pph21Bulanan).toBeGreaterThanOrEqual(0);
      expect(result.pph21Tahunan).toBe(result.pph21Bulanan * 12);
      expect(result.disclaimer).toContain('Oktober 2025');
    });

    it('Menghitung PPh 21 untuk gaji 10 juta, tidak kawin', () => {
      const input: PPh21Input = {
        gajiBulanan: 10000000,
        tunjangan: 0,
        statusKawin: 'TK',
        jumlahAnak: 0,
      };
      const result: PPh21Result = calculatePPh21(input);
      expect(result.pph21Bulanan).toBeGreaterThanOrEqual(0);
      expect(result.pph21Tahunan).toBe(result.pph21Bulanan * 12);
      expect(result.disclaimer).toContain('Oktober 2025');
    });

    it('Menghitung PPh 21 dengan tunjangan', () => {
      const input: PPh21Input = {
        gajiBulanan: 8000000,
        tunjangan: 2000000,
        statusKawin: 'K',
        jumlahAnak: 1,
      };
      const result: PPh21Result = calculatePPh21(input);
      expect(result.totalPenghasilanBulanan).toBe(10000000);
      expect(result.pph21Bulanan).toBeGreaterThanOrEqual(0);
      expect(result.pph21Tahunan).toBe(result.pph21Bulanan * 12);
    });

    it('Menolak input negatif', () => {
      const input: PPh21Input = {
        gajiBulanan: -1000000,
        tunjangan: 0,
        statusKawin: 'K',
        jumlahAnak: 0,
      };
      expect(() => calculatePPh21(input)).toThrow('Input tidak valid');
    });

    it('Menolak input tunjangan negatif', () => {
      const input: PPh21Input = {
        gajiBulanan: 5000000,
        tunjangan: -1000000,
        statusKawin: 'K',
        jumlahAnak: 0,
      };
      expect(() => calculatePPh21(input)).toThrow('Input tidak valid');
    });

    it('Menolak input jumlah anak negatif', () => {
      const input: PPh21Input = {
        gajiBulanan: 5000000,
        tunjangan: 0,
        statusKawin: 'K',
        jumlahAnak: -1,
      };
      expect(() => calculatePPh21(input)).toThrow('Input tidak valid');
    });
  });
});