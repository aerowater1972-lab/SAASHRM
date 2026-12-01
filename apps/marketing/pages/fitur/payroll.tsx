import Link from 'next/link';

export const metadata = {
  title: 'Payroll & Pajak - Flexy HRM',
  description: 'Payroll & pajak: e-Bupot PPh 21 TER, kalkulator PPh 21, UMK/MP, slip gaji otomatis, BPJS.',
};

export default function PayrollPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Payroll & Pajak</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            e-Bupot PPh 21 TER, kalkulator PPh 21, UMK/MP, slip gaji otomatis, BPJS. 
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">e-Bupot PPh 21 TER</h2>
              <p className="text-gray-600 mb-4">
                Dihitung otomatis sesuai PMK 168/2023. Format file siap kirim ke pajak. Tidak perlu tim hukum.
              </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Perhitungan otomatis sesuai regulasi terbaru</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Format file siap kirim ke DJP</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Riwayat pengajuan tersimpan</span>
                </li>
              </ul>
            </div>
            <div className="relative">
              <img
                src="/screenshot-payroll-run.svg"
                alt="Ringkasan proses payroll bulanan beserta rincian gaji karyawan"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div className="relative order-2 lg:order-1">
              <img
                src="/screenshot-payroll-pph21.svg"
                alt="Kalkulator PPh 21 metode TER beserta rincian potongan pajak"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
            <div className="order-1 lg:order-2">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Kalkulator PPh 21 (TER)</h2>
              <p className="text-gray-600 mb-4">
                Input gaji bulanan, tunjangan, status kawin, dan jumlah anak. Hasil: pajak bulanan dan tahunan.
              </p>
              <div className="mt-6">
                <Link href="/kalkulator-pph21" className="inline-flex items-center justify-center px-6 py-3 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors">
                  Coba Kalkulator Gratis
                </Link>
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">UMK/UMP</h2>
              <p className="text-gray-600 mb-4">
                Per provinsi/kabupaten terbaru. 
              </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Data UMK/UMP per daerah terbaru</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Otomatis terintegrasi dengan payroll</span>
                </li>
              </ul>
            </div>
            <div className="relative">
              <img
                src="/screenshot-payroll-umk.svg"
                alt="Pemeriksaan kepatuhan gaji terhadap UMK per lokasi kerja"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
          </div>

          <div className="text-center mt-12">
            <Link href="/signup" className="inline-flex items-center justify-center px-8 py-4 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25">
              Coba Gratis 14 Hari
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
