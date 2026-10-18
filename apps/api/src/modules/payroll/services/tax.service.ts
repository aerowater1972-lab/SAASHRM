import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { EmployeeService } from '@modules/employee/services/employee.service';
import { CreateTaxConfigDto, TaxCalculationDto } from '../dto/tax-config.dto';
import { AnnualMonthInput } from '../dto/annual-tax.dto';

@Injectable()
export class TaxService {
  private readonly PTKP_BASIC = 54_000_000;
  private readonly PTKP_MARRIED = 4_500_000;
  private readonly PTKP_DEPENDENT = 4_500_000;
  private readonly MAX_DEPENDENTS = 3;

  /**
   * TER HARIAN — Lampiran PP 58/2023 jo. PMK 168/2023 (pegawai tidak tetap yang
   * dibayar harian/mingguan/satuan/borongan; tarif × rata-rata bruto SEHARI):
   *   - s.d. Rp450.000            -> 0%
   *   - >Rp450.000 s.d. Rp2,5jt   -> 0,5%
   *   - >Rp2,5jt                  -> tarif Pasal 17 × (50% × bruto sehari)
   * Atas lapisan >Rp2,5jt, 50% × bruto diperlakukan sebagai dasar pengenaan
   * yang dikenai tarif progresif Pasal 17 ayat (1) huruf a (dihitung tahunan
   * via calculateProgressive, tanpa PTKP — PTKP diperhitungkan di SPT tahunan).
   */
  private readonly DAILY_TER_ZERO_LIMIT = 450_000;
  private readonly DAILY_TER_TOP_LIMIT = 2_500_000;
  private readonly DAILY_TER_MID_RATE = 0.5;
  private readonly DAILY_OVER_LIMIT_DPP_RATIO = 0.5;

  /**
   * Tarif Efektif Rata-rata (TER) bulanan — Lampiran PP 58/2023 jo. PMK 168/2023.
   * Tiap entri = [batasAtasPenghasilanBrutoRupiah, tarifPersen], dibaca sebagai
   * "di atas batas sebelumnya s.d. batasAtas -> tarif"; baris terakhir tanpa
   * batas atas (Infinity). Kategori A = TK/0, TK/1, K/0 (44 lapisan);
   * B = TK/2, TK/3, K/1, K/2 (40 lapisan); C = K/3 (41 lapisan); semua 0%..34%.
   * Basis pengenaan: penghasilan BRUTO bulanan (tanpa pengurang BPJS/potongan lain).
   */
  private readonly TER_MONTHLY: Record<string, Array<[number, number]>> = {
    A: [
      [5_400_000, 0], [5_650_000, 0.25], [5_950_000, 0.5], [6_300_000, 0.75],
      [6_750_000, 1], [7_500_000, 1.25], [8_550_000, 1.5], [9_650_000, 1.75],
      [10_050_000, 2], [10_350_000, 2.25], [10_700_000, 2.5], [11_050_000, 3],
      [11_600_000, 3.5], [12_500_000, 4], [13_750_000, 5], [15_100_000, 6],
      [16_950_000, 7], [19_750_000, 8], [24_150_000, 9], [26_450_000, 10],
      [28_000_000, 11], [30_050_000, 12], [32_400_000, 13], [35_400_000, 14],
      [39_100_000, 15], [43_850_000, 16], [47_800_000, 17], [51_400_000, 18],
      [56_300_000, 19], [62_200_000, 20], [68_600_000, 21], [77_500_000, 22],
      [89_000_000, 23], [103_000_000, 24], [125_000_000, 25], [157_000_000, 26],
      [206_000_000, 27], [337_000_000, 28], [454_000_000, 29], [550_000_000, 30],
      [695_000_000, 31], [910_000_000, 32], [1_400_000_000, 33], [Infinity, 34],
    ],
    B: [
      [6_200_000, 0], [6_500_000, 0.25], [6_850_000, 0.5], [7_300_000, 0.75],
      [9_200_000, 1], [10_750_000, 1.5], [11_250_000, 2], [11_600_000, 2.5],
      [12_600_000, 3], [13_600_000, 4], [14_950_000, 5], [16_400_000, 6],
      [18_450_000, 7], [21_850_000, 8], [26_000_000, 9], [27_700_000, 10],
      [29_350_000, 11], [31_450_000, 12], [33_950_000, 13], [37_100_000, 14],
      [41_100_000, 15], [45_800_000, 16], [49_500_000, 17], [53_800_000, 18],
      [58_500_000, 19], [64_000_000, 20], [71_000_000, 21], [80_000_000, 22],
      [93_000_000, 23], [109_000_000, 24], [129_000_000, 25], [163_000_000, 26],
      [211_000_000, 27], [374_000_000, 28], [459_000_000, 29], [555_000_000, 30],
      [704_000_000, 31], [957_000_000, 32], [1_405_000_000, 33], [Infinity, 34],
    ],
    C: [
      [6_600_000, 0], [6_950_000, 0.25], [7_350_000, 0.5], [7_800_000, 0.75],
      [8_850_000, 1], [9_800_000, 1.25], [10_950_000, 1.5], [11_200_000, 1.75],
      [12_050_000, 2], [12_950_000, 3], [14_150_000, 4], [15_550_000, 5],
      [17_050_000, 6], [19_500_000, 7], [22_700_000, 8], [26_600_000, 9],
      [28_100_000, 10], [30_100_000, 11], [32_600_000, 12], [35_400_000, 13],
      [38_900_000, 14], [43_000_000, 15], [47_400_000, 16], [51_200_000, 17],
      [55_800_000, 18], [60_400_000, 19], [66_700_000, 20], [74_500_000, 21],
      [83_200_000, 22], [95_600_000, 23], [110_000_000, 24], [134_000_000, 25],
      [169_000_000, 26], [221_000_000, 27], [390_000_000, 28], [463_000_000, 29],
      [561_000_000, 30], [709_000_000, 31], [965_000_000, 32], [1_419_000_000, 33],
      [Infinity, 34],
    ],
  };

  private readonly PROGRESSIVE_BRACKETS = [
    { min: 0, max: 60_000_000, rate: 0.05 },
    { min: 60_000_000, max: 250_000_000, rate: 0.15 },
    { min: 250_000_000, max: 500_000_000, rate: 0.25 },
    { min: 500_000_000, max: 5_000_000_000, rate: 0.30 },
    { min: 5_000_000_000, max: Infinity, rate: 0.35 },
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly employeeService: EmployeeService,
  ) {}

  async createConfig(tenantId: string, dto: CreateTaxConfigDto) {
    return this.prisma.taxConfig.create({ data: { tenantId, ...dto } as any });
  }

  async getConfigs(tenantId: string) {
    return this.prisma.taxConfig.findMany({
      where: { tenantId },
      orderBy: { effectiveDate: 'desc' } as any,
    });
  }

  async updateConfig(tenantId: string, id: string, dto: Partial<CreateTaxConfigDto>) {
    const config = await this.prisma.taxConfig.findFirst({ where: { id, tenantId } });
    if (!config) throw new NotFoundException(`Tax config ${id} not found`);
    return this.prisma.taxConfig.update({ where: { id }, data: dto as any });
  }

  /**
   * Fallback penentuan kategori TER dari maritalStatus + jumlah dependents
   * bila kolom ptkpCategory kosong (kompatibilitas). Selaras dengan
   * parsePtkpCategory (PMK 168/2023): A = TK/0,TK/1,K/0; B = TK/2,TK/3,K/1,K/2;
   * C = K/3. Uji "kawin" disamakan dengan getPtkp (`=== 'MARRIED'`) agar
   * kategori TER dan PTKP selalu konsisten.
   * Audit 2026-10-14: K/0 dulu salah dipetakan 'B' (mestinya 'A').
   */
  private determineTerCategory(maritalStatus: string, dependents: number): string {
    if (maritalStatus === 'MARRIED') {
      return dependents <= 0 ? 'A' : dependents <= 2 ? 'B' : 'C';
    }
    return dependents <= 1 ? 'A' : 'B';
  }

  /**
   * GapFix Epic 3 v1.3: baca status PTKP dari kolom employee.ptkpCategory
   * (TK/0..TK/3, K/0..K/3) alih-alih konstanta hardcoded + dependents=0.
   * Pengelompokan kategori TER mengikuti PMK 168/2023:
   * A = TK/0, TK/1, K/0; B = TK/2, TK/3, K/1, K/2; C = K/3.
   * Mengembalikan null bila format tak dikenal -> pemanggil fallback
   * ke logika maritalStatus lama (kompatibilitas data lama).
   */
  parsePtkpCategory(ptkpCategory: string | null | undefined): {
    terCategory: string;
    married: boolean;
    dependents: number;
  } | null {
    if (!ptkpCategory) return null;
    const m = /^(TK|K)\/([0-3])$/.exec(ptkpCategory.trim().toUpperCase());
    if (!m) return null;
    const married = m[1] === 'K';
    const dependents = parseInt(m[2], 10);
    let terCategory: string;
    if (!married) {
      terCategory = dependents <= 1 ? 'A' : 'B';
    } else {
      terCategory = dependents <= 0 ? 'A' : dependents <= 2 ? 'B' : 'C';
    }
    return { terCategory, married, dependents };
  }

  private getPtkp(maritalStatus: string, dependents: number): number {
    let ptkp = this.PTKP_BASIC;
    if (maritalStatus === 'MARRIED') {
      ptkp += this.PTKP_MARRIED;
    }
    ptkp += Math.min(dependents, this.MAX_DEPENDENTS) * this.PTKP_DEPENDENT;
    return ptkp;
  }

  private calculateProgressive(netAnnual: number): { tax: number; brackets: any[] } {
    let remaining = netAnnual;
    let totalTax = 0;
    const brackets: any[] = [];

    for (const bracket of this.PROGRESSIVE_BRACKETS) {
      if (remaining <= 0) break;
      const taxableInBracket = Math.min(remaining, (bracket.max ?? Infinity) - bracket.min);
      const tax = taxableInBracket * bracket.rate;
      totalTax += tax;
      brackets.push({
        min: bracket.min,
        max: bracket.max,
        taxableIncome: taxableInBracket,
        rate: bracket.rate,
        tax,
      });
      remaining -= taxableInBracket;
    }

    return { tax: totalTax, brackets };
  }

  /**
   * Cari lapisan TER untuk bruto bulanan: baris pertama dengan
   * batasAtas >= bruto ("di atas batas sebelumnya s.d. batasAtas").
   * Dasar pengenaan bruto murni sesuai PP 58/2023 — tanpa pengurang
   * BPJS/potongan lain (audit P0-2).
   */
  private calculateTer(terCategory: string, grossMonthly: number): { terRate: number; tax: number } {
    const bands = this.TER_MONTHLY[terCategory];
    if (!bands || bands.length === 0) {
      return { terRate: 34, tax: Math.round(grossMonthly * 0.34) };
    }
    for (const [upperBound, rate] of bands) {
      if (grossMonthly <= upperBound) {
        return { terRate: rate, tax: Math.round((grossMonthly * rate) / 100) };
      }
    }
    const lastBand = bands[bands.length - 1];
    return { terRate: lastBand[1], tax: Math.round((grossMonthly * lastBand[1]) / 100) };
  }
  /**
   * PPh 21 TER HARIAN — pegawai tidak tetap / bukan pegawai yang dibayar
   * harian, mingguan, satuan, atau borongan (PP 58/2023 jo. PMK 168/2023).
   *
   * Input `dailyGross` = RATA-RATA bruto SEHARI (= total upah / jumlah hari
   * kerja). Contoh DJP: Rp4.500.000 untuk 10 hari -> Rp450.000/hari -> 0%.
   * - s.d. Rp450.000          : 0%  x bruto sehari
   * - >Rp450.000–Rp2.500.000 : 0,5% x bruto sehari
   * - >Rp2.500.000           : tarif Pasal 17 x (50% x bruto sehari)
   * Contoh DJP lapisan atas: Rp3.000.000/hari ->
   * 5% x 50% x Rp3.000.000 = Rp75.000.
   * PTKP tidak dikurangkan di sini (diperhitungkan dalam SPT Tahunan WP).
   * Tanpa NPWP -> +20% (UU PPh Ps.21 ayat 5a), konsisten dengan calculate().
   */
  async calculateDaily(
    tenantId: string,
    dto: {
      employeeId?: string;
      dailyGross: number;
      workDays?: number;
      withoutNpwp?: boolean;
    },
  ): Promise<{
    method: 'TER_DAILY';
    employeeId: string | null;
    employeeName: string | null;
    dailyGross: number;
    workDays: number;
    totalGross: number;
    layer: 'ZERO' | 'MID' | 'OVER_LIMIT';
    ratePercent?: number;
    dppRatioPercent?: number;
    dpp?: number;
    article17Breakdown?: Array<{ band: string; taxable: number; rate: number; tax: number }>;
    taxPerDay: number;
    tax: number;
    withoutNpwp: boolean;
    effectiveRate: number;
  }> {
    if (!(dto.dailyGross > 0)) {
      throw new BadRequestException('dailyGross harus positif');
    }
    const workDays = dto.workDays ?? 1;
    if (!Number.isInteger(workDays) || workDays < 1 || workDays > 31) {
      throw new BadRequestException('workDays harus bilangan bulat 1..31');
    }

    let employeeName: string | null = null;
    if (dto.employeeId) {
      const employee = await this.employeeService.findById(tenantId, dto.employeeId);
      if (!employee) throw new NotFoundException('Employee not found');
      employeeName = (employee as any).fullName ?? null;
    }

    const totalGross = this.round2(dto.dailyGross * workDays);
    let layer: 'ZERO' | 'MID' | 'OVER_LIMIT';
    let perDay: number;
    let detail: {
      ratePercent?: number;
      dppRatioPercent?: number;
      dpp?: number;
      article17Breakdown?: Array<{ band: string; taxable: number; rate: number; tax: number }>;
    };

    if (dto.dailyGross <= this.DAILY_TER_ZERO_LIMIT) {
      layer = 'ZERO';
      perDay = 0;
      detail = { ratePercent: 0 };
    } else if (dto.dailyGross <= this.DAILY_TER_TOP_LIMIT) {
      layer = 'MID';
      perDay = this.round2(dto.dailyGross * (this.DAILY_TER_MID_RATE / 100));
      detail = { ratePercent: this.DAILY_TER_MID_RATE };
    } else {
      // >Rp2,5jt/hari: tarif Pasal 17 x (50% x bruto sehari).
      layer = 'OVER_LIMIT';
      const dpp = this.round2(dto.dailyGross * this.DAILY_OVER_LIMIT_DPP_RATIO);
      const { tax: article17Tax, brackets } = this.calculateProgressive(dpp);
      perDay = article17Tax;
      detail = {
        dppRatioPercent: this.DAILY_OVER_LIMIT_DPP_RATIO * 100,
        dpp,
        article17Breakdown: brackets,
      };
    }

    const withoutNpwpMultiplier = dto.withoutNpwp ? 1.2 : 1;
    const taxPerDay = this.round2(perDay * withoutNpwpMultiplier);
    const tax = this.round2(taxPerDay * workDays);

    return {
      method: 'TER_DAILY',
      employeeId: dto.employeeId ?? null,
      employeeName,
      dailyGross: this.round2(dto.dailyGross),
      workDays,
      totalGross,
      layer,
      ...detail,
      taxPerDay,
      tax,
      withoutNpwp: dto.withoutNpwp ?? false,
      effectiveRate: totalGross > 0 ? this.round2((tax / totalGross) * 100) : 0,
    };
  }


  /**
   * Config pajak efektif per tanggal periode (ACTIVE + effectiveDate <=
   * tanggal, terbaru). Menutup nondeterminisme findFirst tanpa order.
   */
  async getEffectiveConfig(tenantId: string, atDate: Date): Promise<any | null> {
    return this.prisma.taxConfig.findFirst({
      where: { tenantId, status: 'ACTIVE', effectiveDate: { lte: atDate } },
      orderBy: { effectiveDate: 'desc' },
    });
  }

  private async resolvePeriodDate(tenantId: string, periodId?: string): Promise<Date> {
    if (!periodId) return new Date();
    const period = await this.prisma.payrollPeriod.findFirst({
      where: { id: periodId, tenantId },
    });
    return period?.endDate ?? new Date();
  }

  async calculate(tenantId: string, dto: TaxCalculationDto) {
    const employee = await this.employeeService.findById(tenantId, dto.employeeId);
    if (!employee) throw new NotFoundException('Employee not found');

    const config = dto.taxConfigId
      ? await this.prisma.taxConfig.findFirst({ where: { id: dto.taxConfigId, tenantId } })
      : await this.getEffectiveConfig(tenantId, await this.resolvePeriodDate(tenantId, dto.periodId));

    const result = this.computeTax(employee, {
      grossIncome: dto.grossIncome,
      bpjsDeduction: dto.bpjsDeduction,
      otherDeductions: dto.otherDeductions,
      config,
    });

    return {
      employeeId: dto.employeeId,
      employeeName: employee.fullName,
      periodId: dto.periodId,
      ...result,
    };
  }

  /**
   * Batch variant: same math as calculate(), but the caller supplies the
   * already-fetched employee row and config — zero queries inside.
   */
  async calculateWithConfigs(
    tenantId: string,
    dto: {
      employee: any;
      periodId: string;
      grossIncome?: number;
      bpjsDeduction?: number;
      otherDeductions?: number;
      config: any;
    },
  ) {
    if (!dto.employee) throw new NotFoundException('Employee not found');
    const result = this.computeTax(dto.employee, dto);
    return {
      employeeId: dto.employee.id,
      employeeName: dto.employee.fullName,
      periodId: dto.periodId,
      ...result,
    };
  }

  private computeTax(
    employee: any,
    input: { grossIncome?: number; bpjsDeduction?: number; otherDeductions?: number; config: any },
  ) {
    const grossIncome = input.grossIncome ?? 0;
    const bpjsDeduction = input.bpjsDeduction ?? 0;
    const otherDeductions = input.otherDeductions ?? 0;

    const netMonthly = grossIncome - bpjsDeduction - otherDeductions;
    const netAnnual = netMonthly * 12;
    // Biaya jabatan PPh 21: 5% dari bruto, maks Rp500.000/bulan (Rp6.000.000/tahun).
    const biayaJabatanMonthly = Math.min(this.round2(grossIncome * 0.05), 500_000);
    const biayaJabatanAnnual = this.round2(biayaJabatanMonthly * 12);
    const netAnnualAfterBiayaJabatan = Math.max(0, netAnnual - biayaJabatanAnnual);

    // GapFix Epic 3 v1.3: PTKP dari kolom karyawan; fallback ke
    // maritalStatus bila kolom kosong/format tak dikenal.
    const parsed = this.parsePtkpCategory((employee as any).ptkpCategory);
    const maritalStatus = parsed ? (parsed.married ? 'MARRIED' : 'SINGLE') : (employee.maritalStatus ?? 'SINGLE');
    const dependents = parsed ? parsed.dependents : 0;

    const config = input.config;

    const taxMethod = (config as any)?.taxMethod === 'PROGRESSIVE' ? 'PROGRESSIVE' : 'TER';

    if ((config as any)?.taxMethod === 'GROSS_UP') {
      // JANGAN fallback diam-diam ke TER: gross-up butuh target neto,
      // bukan bruto. Arahkan ke endpoint khusus.
      throw new BadRequestException(
        'Metode GROSS_UP membutuhkan target neto — gunakan POST /payroll/tax/gross-up.',
      );
    }

    let result: any;

    if (taxMethod === 'TER') {
      const terCategory = parsed ? parsed.terCategory : this.determineTerCategory(maritalStatus, dependents);
      // P0-2: dasar TER = penghasilan BRUTO bulanan (PP 58/2023), bukan neto
      // setelah BPJS/potongan lain. Biaya jabatan & PTKP sudah melekat di tabel.
      const terResult = this.calculateTer(terCategory, grossIncome);
      const ptkp = this.getPtkp(maritalStatus, dependents);
      const netAnnualAfterPtkp = Math.max(0, netAnnualAfterBiayaJabatan - ptkp);
      const progressiveResult = this.calculateProgressive(netAnnualAfterPtkp);
      const monthlyTerPph21 = terResult.tax;
      const annualTerPph21 = monthlyTerPph21 * 12;

      result = {
        method: 'TER',
        terCategory,
        terRate: terResult.terRate,
        grossIncome,
        bpjsDeduction,
        otherDeductions,
        netMonthly,
        netAnnual,
        ptkp,
        netAnnualAfterPtkp,
        monthlyPph21: monthlyTerPph21,
        annualPph21: annualTerPph21,
        progressiveAnnual: progressiveResult.tax,
        progressiveBrackets: progressiveResult.brackets,
        note: 'TER method used for monthly withholding; annual reconciliation uses progressive slabs',
      };
    } else {
      const ptkp = this.getPtkp(maritalStatus, dependents);
      // P1: kenakan biaya jabatan (5% bruto, maks Rp6jt/thn) sebelum PTKP —
      // konsisten dengan rekonsiliasi tahunan (calculateAnnual).
      const netAnnualAfterPtkp = Math.max(0, netAnnualAfterBiayaJabatan - ptkp);
      const progressiveResult = this.calculateProgressive(netAnnualAfterPtkp);
      const monthlyPph21 = Math.round(progressiveResult.tax / 12);

      result = {
        method: 'PROGRESSIVE',
        grossIncome,
        bpjsDeduction,
        otherDeductions,
        netMonthly,
        netAnnual,
        biayaJabatanMonthly,
        biayaJabatanAnnual,
        ptkp,
        netAnnualAfterPtkp,
        monthlyPph21,
        annualPph21: progressiveResult.tax,
        brackets: progressiveResult.brackets,
        note: 'Progressive annualized: bruto - biaya jabatan - iuran - PTKP (UU HPP)',
      };
    }

    return result;
  }

  /**
   * Rekonsiliasi PPh21 tahunan (wajib tiap Desember / akhir masa kerja):
   *   bruto setahun - biaya jabatan (5%, maks 500rb x n bulan)
   *   - iuran karyawan - potongan lain = neto setahun
   *   PKP = floor(neto - PTKP, ribuan) -> tarif progresif UU HPP
   *   adjustment Desember = terutang setahun - sudah dipotong (TER).
   * Negatif berarti lebih bayar -> dikompensasi ke karyawan.
   * Menerima entri bulanan eksplisit (auditable); tidak menebak dari slip.
   */
  async calculateAnnual(
    tenantId: string,
    dto: { employeeId: string; year: number; months: AnnualMonthInput[] },
  ) {
    const employee = await this.employeeService.findById(tenantId, dto.employeeId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (!dto.months || dto.months.length === 0) {
      throw new BadRequestException('months wajib diisi minimal 1 bulan');
    }

    const grossAnnual = this.round2(dto.months.reduce((s, m) => s + Number(m.gross || 0), 0));
    const bpjsAnnual = this.round2(dto.months.reduce((s, m) => s + Number(m.bpjsEmployee || 0), 0));
    const otherDeductions = this.round2(dto.months.reduce((s, m) => s + Number(m.otherDeductions || 0), 0));
    const totalWithheld = this.round2(dto.months.reduce((s, m) => s + Number(m.terWithheld || 0), 0));

    const biayaJabatan = Math.min(this.round2(grossAnnual * 0.05), 500000 * dto.months.length);
    const netAnnual = this.round2(grossAnnual - biayaJabatan - bpjsAnnual - otherDeductions);

    const parsed = this.parsePtkpCategory((employee as any).ptkpCategory);
    const ptkpCategory = parsed
      ? (parsed.married ? `K/${parsed.dependents}` : `TK/${parsed.dependents}`)
      : 'TK/0';
    const ptkp = this.getPtkp(
      parsed ? (parsed.married ? 'MARRIED' : 'SINGLE') : (employee.maritalStatus ?? 'SINGLE'),
      parsed ? parsed.dependents : 0,
    );

    const pkp = Math.max(0, Math.floor((netAnnual - ptkp) / 1000) * 1000);
    const { tax: annualTax, brackets } = this.calculateProgressive(pkp);
    const adjustment = this.round2(annualTax - totalWithheld);

    return {
      employeeId: dto.employeeId,
      employeeName: employee.fullName,
      year: dto.year,
      ptkpCategory,
      months: dto.months.length,
      grossAnnual,
      biayaJabatan,
      bpjsAnnual,
      otherDeductions,
      netAnnual,
      ptkp,
      pkp,
      annualTax: this.round2(annualTax),
      totalWithheld,
      adjustment,
      brackets,
      note: adjustment < 0
        ? 'Lebih bayar: kompensasikan ke karyawan (restitusi/kompensasi masa berikutnya)'
        : 'Kurang bayar: potongkan pada masa pajak Desember',
    };
  }

  async finalizeAnnual(
    tenantId: string,
    dto: { employeeId: string; year: number; months: AnnualMonthInput[] },
    userId?: string,
  ) {
    const calc: any = await this.calculateAnnual(tenantId, dto);
    return (this.prisma as any).annualTaxRecord.upsert({
      where: { tenantId_employeeId_year: { tenantId, employeeId: dto.employeeId, year: dto.year } },
      update: {
        grossAnnual: calc.grossAnnual,
        biayaJabatan: calc.biayaJabatan,
        bpjsAnnual: calc.bpjsAnnual,
        otherDeductions: calc.otherDeductions,
        netAnnual: calc.netAnnual,
        ptkpCategory: calc.ptkpCategory,
        ptkp: calc.ptkp,
        pkp: calc.pkp,
        annualTax: calc.annualTax,
        totalWithheld: calc.totalWithheld,
        adjustment: calc.adjustment,
        status: 'FINAL',
        finalizedBy: userId,
        finalizedAt: new Date(),
        monthly: dto.months as any,
      },
      create: {
        tenantId,
        employeeId: dto.employeeId,
        year: dto.year,
        grossAnnual: calc.grossAnnual,
        biayaJabatan: calc.biayaJabatan,
        bpjsAnnual: calc.bpjsAnnual,
        otherDeductions: calc.otherDeductions,
        netAnnual: calc.netAnnual,
        ptkpCategory: calc.ptkpCategory,
        ptkp: calc.ptkp,
        pkp: calc.pkp,
        annualTax: calc.annualTax,
        totalWithheld: calc.totalWithheld,
        adjustment: calc.adjustment,
        status: 'FINAL',
        finalizedBy: userId,
        finalizedAt: new Date(),
        monthly: dto.months as any,
      },
    });
  }

  /**
   * Payload data bukti potong 1721-A1 dari record FINAL (representasi
   * data terstruktur; rendering PDF formulir mengikuti pola slip teks).
   */
  async generateA1(tenantId: string, employeeId: string, year: number) {
    const record = await (this.prisma as any).annualTaxRecord.findUnique({
      where: { tenantId_employeeId_year: { tenantId, employeeId, year } },
    });
    if (!record) throw new NotFoundException('Belum ada rekonsiliasi FINAL untuk karyawan/tahun ini');
    const employee: any = await this.employeeService.findById(tenantId, employeeId);
    const monthly: any[] = Array.isArray(record.monthly) ? record.monthly : [];
    return {
      form: '1721-A1',
      year,
      employee: {
        name: employee?.fullName,
        taxIdNumber: employee?.taxIdNumber ?? null,
        address: employee?.address ?? null,
      },
      ptkpCategory: record.ptkpCategory,
      totals: {
        grossAnnual: Number(record.grossAnnual),
        biayaJabatan: Number(record.biayaJabatan),
        bpjsAnnual: Number(record.bpjsAnnual),
        netAnnual: Number(record.netAnnual),
        ptkp: Number(record.ptkp),
        pkp: Number(record.pkp),
        annualTax: Number(record.annualTax),
        totalWithheld: Number(record.totalWithheld),
        adjustment: Number(record.adjustment),
      },
      monthly: monthly.map((m: any) => ({
        month: m.month,
        gross: Number(m.gross || 0),
        terWithheld: Number(m.terWithheld || 0),
      })),
      status: record.status,
      finalizedAt: record.finalizedAt,
    };
  }

  private round2(n: number): number {
    return Math.round(n * 100) / 100;
  }

  /**
   * Metode GROSS_UP (tunjangan pajak): cari bruto bulanan G sehingga
   * G - PPh_progresif(G) = target neto. Biaya jabatan 5% bruto (maks
   * Rp6.000.000/thn) diperhitungkan sebelum PTKP (audit P1). Diselesaikan dengan bisection
   * pada basis tahunan (f monoton naik karena tarif marjinal < 100%).
   * Menggantikan silent-fallback ke TER bila taxMethod = GROSS_UP.
   */
  async calculateGrossUp(tenantId: string, dto: { employeeId: string; netMonthlyTarget: number }) {
    const employee = await this.employeeService.findById(tenantId, dto.employeeId);
    if (!employee) throw new NotFoundException('Employee not found');
    if (!(dto.netMonthlyTarget > 0)) {
      throw new BadRequestException('netMonthlyTarget harus positif');
    }

    const parsed = this.parsePtkpCategory((employee as any).ptkpCategory);
    const ptkp = this.getPtkp(
      parsed ? (parsed.married ? 'MARRIED' : 'SINGLE') : (employee.maritalStatus ?? 'SINGLE'),
      parsed ? parsed.dependents : 0,
    );

    const netAnnualTarget = dto.netMonthlyTarget * 12;
    const netOf = (grossAnnual: number) => {
      // P1: biaya jabatan 5% bruto (maks Rp6.000.000/thn) dikurangkan sebelum PTKP.
      const biayaJabatan = Math.min(grossAnnual * 0.05, 6_000_000);
      const taxable = Math.max(0, grossAnnual - biayaJabatan - ptkp);
      return grossAnnual - this.calculateProgressive(taxable).tax;
    };

    let low = netAnnualTarget;
    let high = netAnnualTarget * 3;
    while (netOf(high) < netAnnualTarget) {
      high *= 2;
      if (high > netAnnualTarget * 100) {
        throw new BadRequestException('Gagal konvergensi gross-up untuk target ini');
      }
    }
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      if (netOf(mid) < netAnnualTarget) low = mid;
      else high = mid;
    }
    const annualGross = Math.round(high);
    const grossMonthly = Math.round(annualGross / 12);
    const annualTax = this.round2(annualGross - netOf(annualGross));

    return {
      method: 'GROSS_UP',
      employeeId: dto.employeeId,
      employeeName: employee.fullName,
      ptkp,
      netMonthlyTarget: dto.netMonthlyTarget,
      grossMonthly,
      biayaJabatanMonthly: this.round2(Math.min(grossMonthly * 0.05, 500_000)),
      annualGross,
      biayaJabatanAnnual: this.round2(Math.min(annualGross * 0.05, 6_000_000)),
      annualTax,
      checkNetAnnual: this.round2(annualGross - annualTax),
    };
  }
}