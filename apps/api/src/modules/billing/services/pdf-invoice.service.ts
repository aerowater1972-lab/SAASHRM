import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import PDFKit from 'pdfkit';

/**
 * Generate PDF invoice untuk dokumen tagihan tenant.
 * Output: Buffer PDF yang dapat disimpan sebagai lampiran email atau
 * diunduh melalui endpoint.
 */
@Injectable()
export class PdfInvoiceService {
  private readonly logger = new Logger(PdfInvoiceService.name);

  constructor(private readonly prisma: PrismaService) {}

  async generateInvoicePdf(invoiceId: string): Promise<Buffer> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        tenant: { select: { id: true, name: true, domain: true } },
        subscription: {
          include: { plan: { select: { code: true, name: true } } },
        },
        items: true,
      },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} tidak ditemukan`);
    }

    const doc: any = new (PDFKit as any)({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    // ---------- Header ----------
    doc.fontSize(20).fillColor('#1f2937').text('INVOICE', 50, 50, { align: 'right' });
    doc.fontSize(10).fillColor('#6b7280').text('Flexy HRMS Platform', 50, 70);
    doc.text('Sistem Manajemen Sumber Daya Manusia', 50, 82);

    // ---------- Invoice info ----------
    doc.fontSize(12).fillColor('#1f2937').text(`Nomor: ${invoice.number}`, 50, 110);
    doc.text(`Status: ${invoice.status}`, 50, 122);
    doc.text(`Tanggal: ${invoice.createdAt.toLocaleDateString('id-ID')}`, 50, 134);
    doc.text(`Jatuh Tempo: ${invoice.dueAt.toLocaleDateString('id-ID')}`, 50, 146);
    doc.text(`Mata Uang: ${invoice.currency}`, 50, 158);

    // ---------- Tenan ----------
    doc.fontSize(14).fillColor('#1f2937').text('Bill To', 50, 180);
    doc.fontSize(10).fillColor('#374151').text(invoice.tenant.name, 50, 192);
    doc.text(`Domain: ${invoice.tenant.domain}`, 50, 204);
    if (invoice.subscription) {
      doc.text(`Paket: ${invoice.subscription.plan.name} (${invoice.subscription.plan.code})`, 50, 216);
    }

    // ---------- Line items ----------
    const tableTop = 250;
    doc.fontSize(12).fillColor('#1f2937').text('Item', 50, tableTop);
    doc.text('Qty', 300, tableTop);
    textRight(doc, 'Harga Satuan', 420, tableTop);
    textRight(doc, 'Jumlah', 520, tableTop);

    let y = tableTop + 20;
    let grandTotal = 0;
    for (const item of invoice.items) {
      const itemTotal = Number(item.unitPrice) * Number(item.quantity);
      grandTotal += itemTotal;
      doc.fontSize(10).fillColor('#374151').text(item.description, 50, y, { width: 240 });
      doc.text(String(item.quantity), 300, y, { align: 'right', width: 50 });
      textRight(doc, formatCurrency(Number(item.unitPrice), invoice.currency), 420, y, { width: 90 });
      textRight(doc, formatCurrency(itemTotal, invoice.currency), 520, y, { width: 70 });
      y += 24;
    }

    // ---------- Totals ----------
    const taxTotal = grandTotal * (Number(invoice.taxRate) / 100);
    const finalTotal = grandTotal + taxTotal;

    doc.fontSize(10).fillColor('#6b7280').text('Subtotal', 420, y + 10, { align: 'right', width: 90 });
    textRight(doc, formatCurrency(grandTotal, invoice.currency), 520, y + 10, { width: 70 });

    doc.text('Pajak', 420, y + 24, { align: 'right', width: 90 });
    textRight(doc, formatCurrency(taxTotal, invoice.currency), 520, y + 24, { width: 70 });

    doc.fontSize(12).fillColor('#1f2937').text('Total', 420, y + 44, { align: 'right', width: 90 });
    textRight(doc, formatCurrency(finalTotal, invoice.currency), 520, y + 44, { width: 70 });

    // ---------- Footer ----------
    doc.fontSize(8).fillColor('#9ca3af').text(
      'Dibuat oleh Flexy HRMS Platform - Dokumen ini merupakan invoice resmi.',
      50,
      740,
      { align: 'center', width: 500 },
    );

    doc.end();

    return new Promise((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });
  }
}

function textRight(
  doc: any,
  text: string,
  x: number,
  y: number,
  opts?: { width?: number; align?: string },
) {
  doc.text(text, x, y, { ...opts, align: 'right' });
}

function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: currency === 'IDR' ? 'IDR' : 'USD',
  }).format(amount);
}
