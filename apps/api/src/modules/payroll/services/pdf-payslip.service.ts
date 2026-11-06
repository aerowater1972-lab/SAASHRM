import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import PDFKit from 'pdfkit';

/**
 * Generate PDF payslip (slip gaji) sesuai PP 35/2021 Pasal 90.
 * Payslip wajib memuat:
 * - Identitas pekerja (nama, NIK, jabatan, golongan)
 * - Periode gaji
 * - Rincian penghasilan (pokok, tunjangan, lembur, dll)
 * - Rincian potongan (BPJS, PPh 21, pinjaman, dll)
 * - Gaji bersih
 * - Tanda tangan pemberi kerja
 */
@Injectable()
export class PdfPayslipService {
  private readonly logger = new Logger(PdfPayslipService.name);

  constructor(private readonly prisma: PrismaService) {}

  async generatePayslipPdf(payslipId: string, tenantId: string): Promise<Buffer> {
    const payslip = await this.prisma.payslip.findFirst({
      where: { id: payslipId, tenantId },
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            fullName: true,
            gender: true,
            birthDate: true,
            province: true,
            city: true,
            employments: {
              where: { isActive: true },
              include: { department: true, position: true, grade: true },
              take: 1,
            },
          },
        },
        run: { include: { period: true } },
        items: { include: { component: true } },
      },
    });

    if (!payslip) {
      throw new NotFoundException(`Payslip ${payslipId} tidak ditemukan`);
    }

    const employee = payslip.employee as any;
    const employment = employee.employments?.[0];
    const department = employment?.department?.name ?? '-';
    const position = employment?.position?.name ?? '-';
    const grade = employment?.grade?.name ?? '-';
    const gradeLevel = employment?.grade?.level ?? '-';

    const doc: any = new (PDFKit as any)({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    // ---------- Header ----------
    doc.fontSize(18).fillColor('#1f2937').text('SLIP GAJI', 50, 40, { align: 'center' });
    doc.fontSize(10).fillColor('#6b7280').text('Flexy HRMS Platform', 50, 60, { align: 'center' });
    doc.moveDown(0.5);

    // ---------- Employee Info ----------
    doc.fontSize(11).fillColor('#1f2937');
    const infoY = 90;
    const leftCol = 50;
    const rightCol = 320;

    doc.fontSize(10).fillColor('#6b7280').text('NAMA', 50, infoY);
    doc.fontSize(10).fillColor('#1f2937').text(employee.fullName ?? '-', 130, infoY);
    doc.fontSize(10).fillColor('#6b7280').text('NIK', 320, infoY);
    doc.fontSize(10).fillColor('#1f2937').text(employee.employeeId ?? '-', 400, infoY);

    doc.fontSize(10).fillColor('#6b7280').text('DEPARTEMEN', 50, infoY + 16);
    doc.fontSize(10).fillColor('#1f2937').text(department, 130, infoY + 16);
    doc.fontSize(10).fillColor('#6b7280').text('JABATAN', 320, infoY + 16);
    doc.fontSize(10).fillColor('#1f2937').text(position, 400, infoY + 16);

    doc.fontSize(10).fillColor('#6b7280').text('GOLONGAN', 50, infoY + 32);
    doc.fontSize(10).fillColor('#1f2937').text(`${grade} (Level ${gradeLevel})`, 130, infoY + 32);
    doc.fontSize(10).fillColor('#6b7280').text('STATUS', 320, infoY + 32);
    doc.fontSize(10).fillColor('#1f2937').text(employee.gender === 'FEMALE' ? 'PEREMPUAN' : 'LAKI-LAKI', 400, infoY + 32);

    // Period
    const period = payslip.run?.period;
    const periodStr = period ? `${period.name} (${new Date(period.startDate).toLocaleDateString('id-ID')} - ${new Date(period.endDate).toLocaleDateString('id-ID')})` : '-';
    doc.fontSize(10).fillColor('#6b7280').text('PERIODE', 50, infoY + 48);
    doc.fontSize(10).fillColor('#1f2937').text(periodStr, 130, infoY + 48);

    // ---------- Line Items ----------
    const tableTop = 180;
    doc.fontSize(11).fillColor('#1f2937').text('RINCIAN PENGHASILAN', 50, tableTop);
    doc.fontSize(10).fillColor('#6b7280').text('KOMPONEN', 50, tableTop + 20);
    doc.text('JUMLAH (IDR)', 420, tableTop + 20, { align: 'right', width: 100 });

    let y = tableTop + 35;
    let totalEarnings = 0;
    let totalDeductions = 0;

    // Earnings section
    doc.fontSize(9).fillColor('#1f2937').font('Helvetica-Bold').text('PENGHASILAN', 50, y);
    y += 18;

    for (const item of payslip.items) {
      const comp = item.component as any;
      const amount = Number(item.amount);
      const isEarning = comp?.type === 'EARNING' || comp?.type === 'ALLOWANCE' || comp?.type === 'OVERTIME' || comp?.type === 'BONUS' || comp?.type === 'THR';

      if (isEarning) {
        totalEarnings += amount;
        doc.fontSize(9).fillColor('#1f2937').text(comp?.name ?? comp?.code ?? 'Komponen', 60, y, { width: 340 });
        doc.text(formatCurrency(amount), 480, y, { align: 'right', width: 80 });
        y += 16;
      }
    }

    // Deductions section
    y += 8;
    doc.fontSize(9).fillColor('#1f2937').font('Helvetica-Bold').text('POTONGAN', 50, y);
    y += 18;

    for (const item of payslip.items) {
      const comp = item.component as any;
      const amount = Number(item.amount);
      const isDeduction = comp?.type === 'BPJS_KES' || comp?.type === 'BPJS_KET' || comp?.type === 'PPH21' || comp?.type === 'LOAN' || comp?.type === 'DEDUCTION';

      if (isDeduction) {
        totalDeductions += amount;
        doc.fontSize(9).fillColor('#1f2937').text(comp?.name ?? comp?.code ?? 'Komponen', 60, y, { width: 340 });
        doc.text(formatCurrency(amount), 480, y, { align: 'right', width: 80 });
        y += 16;
      }
    }

    // Totals
    y += 8;
    doc.moveTo(50, y).lineTo(550, y).strokeColor('#d1d5db').stroke();
    y += 10;

    const netPay = Number(payslip.netPay);
    const grossPay = Number(payslip.grossPay);

    doc.fontSize(10).fillColor('#6b7280').text('Total Penghasilan', 60, y, { width: 300 });
    doc.text(formatCurrency(grossPay), 480, y, { align: 'right', width: 80 });
    y += 18;

    doc.fontSize(10).fillColor('#6b7280').text('Total Potongan', 60, y, { width: 300 });
    doc.text(formatCurrency(totalDeductions), 480, y, { align: 'right', width: 80 });
    y += 18;

    doc.moveTo(50, y).lineTo(550, y).strokeColor('#1f2937').lineWidth(1).stroke();
    y += 10;

    doc.fontSize(12).fillColor('#1f2937').font('Helvetica-Bold').text('GAJI BERSIH', 60, y, { width: 300 });
    doc.fontSize(12).font('Helvetica-Bold').text(formatCurrency(netPay), 480, y, { align: 'right', width: 80 });
    y += 30;

    // Footer
    doc.fontSize(8).fillColor('#9ca3af').text(
      'Dokumen ini merupakan slip gaji resmi sesuai PP 35/2021 Pasal 90. Disimpan sebagai bukti pembayaran gaji.',
      50,
      750,
      { align: 'center', width: 500 },
    );

    // Signature lines
    y = 650;
    doc.fontSize(9).fillColor('#1f2937').text('Disetujui,', 50, y);
    doc.text('Pegawai,', 320, y);
    y += 60;
    doc.text('(Tanda Tangan)', 50, y);
    doc.text('(Tanda Tangan)', 320, y);

    doc.end();

    return new Promise((resolve, reject) => {
      const docRef = doc as any;
      docRef.on('end', () => resolve(Buffer.concat(chunks)));
      docRef.on('error', reject);
    });
  }
}

function formatCurrency(amount: number, currency: string = 'IDR'): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: currency === 'IDR' ? 'IDR' : 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}