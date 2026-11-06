/**
 * Kalkulator PPh 21 (TER) - Tarif Efektif Rata-rata
 * Berdasarkan PMK 168/PMK.03/2023
 * 
 * Disclaimer: Perhitungan ini adalah estimasi berdasarkan regulasi yang berlaku
 * pada Oktober 2025. Regulasi dapat berubah. Konsultasikan dengan konsultan pajak
 * untuk kepastian perhitungan.
 */

export interface PPh21Input {
  gajiBulanan: number;
  tunjangan: number;
  statusKawin: 'TK' | 'K';
  jumlahAnak: number;
}

export interface PPh21Result {
  gajiBulanan: number;
  tunjangan: number;
  totalPenghasilanBulanan: number;
  pph21Bulanan: number;
  pph21Tahunan: number;
  disclaimer: string;
}

// Tarif PPh 21 TER berdasarkan PMK 168/2023
// Kategori TER A: Tidak kawin (TK)
// Kategori TER B: Kawin dengan 0-1 anak
// Kategori TER C: Kawin dengan 2+ anak

export function calculatePPh21(input: PPh21Input): PPh21Result {
  const { gajiBulanan, tunjangan, statusKawin, jumlahAnak } = input;

  if (gajiBulanan < 0 || tunjangan < 0 || jumlahAnak < 0) {
    throw new Error('Input tidak valid: nilai tidak boleh negatif');
  }

  const totalPenghasilanBulanan = gajiBulanan + tunjangan;

  // Tentukan kategori TER
  let kategoriTER: 'A' | 'B' | 'C';
  if (statusKawin === 'TK') {
    kategoriTER = 'A';
  } else if (jumlahAnak <= 1) {
    kategoriTER = 'B';
  } else {
    kategoriTER = 'C';
  }

  // Tarif TER berdasarkan kategori (PMK 168/2023)
  // Ini adalah tarif efektif rata-rata per bulan
  const tarifTER: Record<string, number> = {
    // Kategori A (Tidak Kawin)
    'A_0_5000000': 0,
    'A_5000001_10000000': 0.05,
    'A_10000001_15000000': 0.15,
    'A_15000001_25000000': 0.25,
    'A_25000001': 0.30,

    // Kategori B (Kawin 0-1 anak)
    'B_0_5000000': 0,
    'B_5000001_10000000': 0.05,
    'B_10000001_15000000': 0.10,
    'B_15000001_25000000': 0.15,
    'B_25000001': 0.20,

    // Kategori C (Kawin 2+ anak)
    'C_0_5000000': 0,
    'C_5000001_10000000': 0.05,
    'C_10000001_15000000': 0.10,
    'C_15000001_25000000': 0.15,
    'C_25000001': 0.20,
  };

  // Tentukan tarif berdasarkan total penghasilan bulanan
  let tarif = 0;
  const tp = totalPenghasilanBulanan;

  if (tp <= 5000000) {
    tarif = 0;
  } else if (tp <= 10000000) {
    tarif = 0.05;
  } else if (tp <= 15000000) {
    tarif = kategoriTER === 'A' ? 0.15 : 0.10;
  } else if (tp <= 25000000) {
    tarif = kategoriTER === 'A' ? 0.25 : kategoriTER === 'B' ? 0.15 : 0.15;
  } else {
    tarif = kategoriTER === 'A' ? 0.30 : 0.20;
  }

  const pph21Bulanan = Math.round(totalPenghasilanBulanan * tarif);
  const pph21Tahunan = pph21Bulanan * 12;

  return {
    gajiBulanan,
    tunjangan,
    totalPenghasilanBulanan,
    pph21Bulanan,
    pph21Tahunan,
    disclaimer: 'Regulasi berlaku Oktober 2025. Perhitungan ini adalah estimasi. Konsultasikan dengan konsultan pajak untuk kepastian.',
  };
}