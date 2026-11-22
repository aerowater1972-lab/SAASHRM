/**
 * Kalkulator THR (Tunjangan Hari Raya)
 * Berdasarkan PP 35/2021 dan regulasi terkait
 * 
 * Disclaimer: Perhitungan ini adalah estimasi berdasarkan regulasi yang berlaku
 * pada Oktober 2025. Regulasi dapat berubah. Konsultasikan dengan konsultan HR
 * untuk kepastian perhitungan.
 */

export interface THRInput {
  gajiBulanan: number;
  bulanCuti: number; // Bulan cuti yang diambil selama 1 tahun
  bonusTahunan: number;
}

export interface THRResult {
  gajiBulanan: number;
  bulanCuti: number;
  bonusTahunan: number;
  totalTHR: number;
  komponenTHR: {
    thrGaji: number;
    thrCuti: number;
    thrBonus: number;
  };
  disclaimer: string;
}

export function calculateTHR(input: THRInput): THRResult {
  const { gajiBulanan, bulanCuti, bonusTahunan } = input;

  if (gajiBulanan < 0 || bulanCuti < 0 || bonusTahunan < 0) {
    throw new Error('Input tidak valid: nilai tidak boleh negatif');
  }

  if (bulanCuti > 12) {
    throw new Error('Input tidak valid: bulan cuti tidak boleh lebih dari 12');
  }

  // THR berdasarkan PP 35/2021
  // 1. THR Gaji: 1/12 * gaji bulanan * 12 (1 bulan gaji)
  const thrGaji = gajiBulanan;

  // 2. THR Cuti: 1/12 * gaji bulanan * bulan cuti yang diambil
  const thrCuti = (gajiBulanan / 12) * bulanCuti;

  // 3. THR Bonus: bonus tahunan (jika ada)
  const thrBonus = bonusTahunan;

  const totalTHR = thrGaji + thrCuti + thrBonus;

  return {
    gajiBulanan,
    bulanCuti,
    bonusTahunan,
    totalTHR,
    komponenTHR: {
      thrGaji,
      thrCuti,
      thrBonus,
    },
    disclaimer: 'Regulasi berlaku Oktober 2025. Perhitungan ini adalah estimasi. Konsultasikan dengan konsultan HR untuk kepastian.',
  };
}