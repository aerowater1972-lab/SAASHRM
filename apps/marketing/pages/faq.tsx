import Link from 'next/link';

export const metadata = {
  title: 'FAQ - Flexy HRM',
  description: 'Pertanyaan yang sering diajukan tentang Flexy HRMS.',
};

const faqs = [
  { q: 'Apakah data biometrik kami aman?', a: 'Dienkripsi AES-256-GCM di RDS, kunci dikelola KMS, dilindungi anti fake-GPS + liveness backend.' },
  { q: 'Apakah sesuai UU PDP No. 27/2022?', a: 'Ya, kami mengimplementasikan prinsip pemrosesan data minimal, consent tertulis, enkripsi at-rest, dan audit log yang tidak bisa diubah.' },
  { q: 'Apakah bisa digunakan untuk perusahaan 50 karyawan?', a: 'Ya, dikileng desain untuk UKM-Menengah, skalasi hingga 500+ karyawan di satu tenant tanpa berganti platform.' },
  { q: 'Bagaimana dengan e-Bupot PPh 21?', a: 'Dihitung otomatis sesuai PMK 168/2023, format file siap kirim ke pajak.' },
  { q: 'Apa batas atas karyawan?', a: 'Tidak ada batas teknis, skalasi dari 50 hingga 500+ karyawan di satu tenant tanpa berganti platform.' },
  { q: 'Bagaimana dengan integrasi SSO?', a: 'SAML2 tersedia, bisa dikonfigurasi domain perusahaan.' },
  { q: 'Bagaimana cara mengambil paket langganan?', a: 'Dari Platform Console — fitur diaktifkan/matikan, tanpa mengganti platform.' },
  { q: 'Apa yang terjadi saat trial berakhir?', a: 'Baca-only mode, data tidak dihapus, upgrade ke paket berbayar untuk melanjutkan.' },
  { q: 'Apakah ada kontrak jangka panjang?', a: 'Tidak ada kontrak paksa, bulan-bulan boleh cancel, fitur diaktifkan/matikan dari Platform Console.' },
  { q: 'Bagaimana kompliance dengan UU PDP No. 27/2022?', a: 'Kami mengimplementasikan prinsip pemrosesan data minimal, consent tertulis, enkripsi at-rest, dan audit log yang tidak bisa diubah.' },
  { q: 'Bagaimana cara migrasi data dari sistem lama?', a: 'Bantuan impor CSV + tim implementasi bantuan + validasi data ganda di sistem baru.' },
  { q: 'Apakah ada batasan jumlah absensi per hari?', a: 'Tidak ada batasan teknis, tetapi lembur diatur sesuai PP 35/2021 (lembur > 30 menit per hari, lembur maksimal 4 jam/hari).' },
  { q: 'Bagaimana dengan izin cuti?', a: 'Sistem mengelola cuti tahunan, cuti sakit, dan cuti khusus sesuai regulasi kerja, dengan persetujuan manajer dan otomated tracking.' },
  { q: 'Apa saja fitur yang harus ada di sistem absensi?', a: 'Verifikasi liveness, anti fake-GPS, enkripsi template, audit log, RBAC module:action, laporan kehadiran harian/mingguan, integrasi dengan payroll.' },
];

export default function FAQPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Pertanyaan yang Sering Diajukan</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Temukan jawaban untuk pertanyaan umum tentang Flexy HRMS.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max max-w-3xl">
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <details key={i} className="group bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <summary className="flex items-center justify-between p-6 cursor-pointer font-semibold text-gray-900 hover:bg-gray-50 transition-colors">
                  {faq.q}
                  <svg className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform flex-shrink-0 ml-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <div className="px-6 pb-6 text-gray-600">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>

          <div className="text-center mt-12">
            <p className="text-gray-600 mb-4">Masih ada pertanyaan?</p>
            <Link href="/hubungi-sales" className="inline-flex items-center justify-center px-8 py-4 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25">
              Hubungi Sales
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}