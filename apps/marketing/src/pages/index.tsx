import Image from 'next/image';
import Link from 'next/link';

export const metadata = {
  title: 'Flexy HRM - HRM Multi-Tenant untuk Kompliance Indonesia',
  description: 'Anti fake-GPS + liveness backend, e-Bupot PPh 21 otomatis, UMK/UMP — skalasi dari 50 hingga 500+ karyawan tanpa berganti platform.',
  openGraph: {
    title: 'Flexy HRM - HRM Multi-Tenant untuk Kompliance Indonesia',
    description: 'Anti fake-GPS + liveness backend, e-Bupot PPh 21 otomatis, UMK/UMP — skalasi dari 50 hingga 500+ karyawan',
    images: ['/flexy-hrms-logo.svg'],
  },
};

export default function Home() {
  return (
    <main className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-blue-50 to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="text-center lg:text-left">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-gray-900 mb-6 leading-tight">
                HRM Multi-Tenant yang Dibuat untuk Kompliance Indonesia
              </h1>
              <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                Anti fake-GPS + liveness backend, e-Bupot PPh 21 otomatis, UMK/UMP —
                skalasi dari 50 hingga 500+ karyawan tanpa berganti platform.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center px-8 py-4 bg-blue-600 text-white text-lg font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25"
                >
                  Coba Gratis 14 Hari
                </Link>
                <a
                  href="https://wa.me/628xxxxx?text=Halo%20Tim%20Flexy%20HRMS,%20saya%20ingin%20tanyakan%20tentang%20fitur"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-8 py-4 border-2 border-blue-600 text-blue-600 text-lg font-semibold rounded-full hover:bg-blue-50 transition-colors"
                >
                  Hubungi Sales via WhatsApp
                </a>
              </div>
            </div>
            <div className="relative">
              <Image
                src="/flexy-hrms-dashboard.svg"
                alt="Flexy HRMS Dashboard - Absensi, Payroll, Karyawan"
                width={600}
                height={400}
                className="rounded-2xl shadow-2xl"
                priority
              />
            </div>
          </div>
        </div>
      </section>

      {/* Trust Numbers Section */}
      <section className="py-12 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-4xl font-bold text-blue-600 mb-2">10+</div>
              <div className="text-sm text-gray-600">Modul Terintegrasi</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-blue-600 mb-2">50-500+</div>
              <div className="text-sm text-gray-600">Skala Karyawan</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-blue-600 mb-2">1 Minggu</div>
              <div className="text-sm text-gray-600">Implementasi</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-blue-600 mb-2">100%</div>
              <div className="text-sm text-gray-600">Kompliance Pajak</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Manfaat Utama */}
      <section className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl sm:text-4xl font-bold text-center text-gray-900 mb-4">
            3 Manfaat Utama
          </h2>
          <p className="text-lg text-gray-600 text-center mb-12 max-w-2xl mx-auto">
            Dibangun khusus untuk UKM-Menengah Indonesia yang butuh kompliance dan skalabilitas
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-shadow border border-gray-100">
              <div className="w-16 h-16 mx-auto mb-6 bg-blue-100 rounded-2xl flex items-center justify-center">
                <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Anti fake-GPS + Liveness</h3>
              <p className="text-gray-600 leading-relaxed">
                Verifikasi dilakukan di server, tidak bisa dimanipulasi waktu & lokasi. Bukti: <code className="text-xs bg-gray-100 px-1 rounded">liveness.service.ts</code>
              </p>
            </div>
            <div className="text-center p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-shadow border border-gray-100">
              <div className="w-16 h-16 mx-auto mb-6 bg-green-100 rounded-2xl flex items-center justify-center">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Kompliance Terjaga</h3>
              <p className="text-gray-600 leading-relaxed">
                e-Bupot PPh 21, UMK/MP otomatis, regulasi tetap diperbarui. Bukti: <code className="text-xs bg-gray-100 px-1 rounded">ebupot.module.ts</code>
              </p>
            </div>
            <div className="text-center p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-shadow border border-gray-100">
              <div className="w-16 h-16 mx-auto mb-6 bg-purple-100 rounded-2xl flex items-center justify-center">
                <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Set & Lupa</h3>
              <p className="text-gray-600 leading-relaxed">
                Mulai dari 50 karyawan, skalasi hingga 500+ di satu tenant. Bukti: <code className="text-xs bg-gray-100 px-1 rounded">billing.service.ts</code>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Fitur Grid */}
      <section className="py-16 lg:py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl sm:text-4xl font-bold text-center text-gray-900 mb-4">
            Fitur Utama
          </h2>
          <p className="text-lg text-gray-600 text-center mb-12 max-w-2xl mx-auto">
            Semua yang Anda butuhkan untuk manajemen HR yang komprehensif
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="group p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-all hover:-translate-y-1 border border-gray-100">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center mb-6 group-hover:bg-blue-200 transition-colors">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Absensi & Kehadiran</h3>
              <p className="text-gray-600 leading-relaxed">
                Verifikasi liveness, anti fake-GPS, manajemen shift, lembur PP 35/2021, anti cheating
              </p>
            </div>
            <div className="group p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-all hover:-translate-y-1 border border-gray-100">
              <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center mb-6 group-hover:bg-green-200 transition-colors">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Payroll & Pajak</h3>
              <p className="text-gray-600 leading-relaxed">
                e-Bupot PPh 21 TER, kalkulator PPh 21, UMK/MP, slip gaji otomatis, BPJS
              </p>
            </div>
            <div className="group p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-all hover:-translate-y-1 border border-gray-100">
              <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center mb-6 group-hover:bg-purple-200 transition-colors">
                <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">HR Administration</h3>
              <p className="text-gray-600 leading-relaxed">
                Kelola karyawan, cuti, lembur, surat peringatan, K3 & LKS Bipartit
              </p>
            </div>
            <div className="group p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-all hover:-translate-y-1 border border-gray-100">
              <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center mb-6 group-hover:bg-orange-200 transition-colors">
                <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Analytics & Laporan</h3>
              <p className="text-gray-600 leading-relaxed">
                Dashboard komprehensif, laporan kehadiran, payroll, dan kompliance
              </p>
            </div>
            <div className="group p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-all hover:-translate-y-1 border border-gray-100">
              <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center mb-6 group-hover:bg-red-200 transition-colors">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Keamanan & SSO</h3>
              <p className="text-gray-600 leading-relaxed">
                RBAC module:action, audit log, SSO SAML2, enkripsi AES-256-GCM
              </p>
            </div>
            <div className="group p-8 rounded-2xl bg-white shadow-sm hover:shadow-lg transition-all hover:-translate-y-1 border border-gray-100">
              <div className="w-12 h-12 bg-cyan-100 rounded-xl flex items-center justify-center mb-6 group-hover:bg-cyan-200 transition-colors">
                <svg className="w-6 h-6 text-cyan-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">ESS & Mobile</h3>
              <p className="text-gray-600 leading-relaxed">
                Employee Self-Service web & mobile, clock-in via mobile app
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl sm:text-4xl font-bold text-center text-gray-900 mb-4">
            Dipercaya oleh UKM-Menengah
          </h2>
          <p className="text-lg text-gray-600 text-center mb-12 max-w-2xl mx-auto">
            [ISI DATA NYATA] — Testimoni pelanggan akan ditampilkan di sini
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-2xl bg-gray-50 border border-gray-200">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-gray-200 rounded-full mr-4"></div>
                <div>
                  <div className="font-bold text-gray-900">[ISI DATA NYATA]</div>
                  <div className="text-sm text-gray-500">[ISI DATA NYATA]</div>
                </div>
              </div>
              <p className="text-gray-600 italic">
                "[ISI DATA NYATA] — testimoni pelanggan akan ditampilkan di sini setelah data nyata tersedia."
              </p>
            </div>
            <div className="p-8 rounded-2xl bg-gray-50 border border-gray-200">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-gray-200 rounded-full mr-4"></div>
                <div>
                  <div className="font-bold text-gray-900">[ISI DATA NYATA]</div>
                  <div className="text-sm text-gray-500">[ISI DATA NYATA]</div>
                </div>
              </div>
              <p className="text-gray-600 italic">
                "[ISI DATA NYATA] — testimoni pelanggan akan ditampilkan di sini setelah data nyata tersedia."
              </p>
            </div>
            <div className="p-8 rounded-2xl bg-gray-50 border border-gray-200">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-gray-200 rounded-full mr-4"></div>
                <div>
                  <div className="font-bold text-gray-900">[ISI DATA NYATA]</div>
                  <div className="text-sm text-gray-500">[ISI DATA NYATA]</div>
                </div>
              </div>
              <p className="text-gray-600 italic">
                "[ISI DATA NYATA] — testimoni pelanggan akan ditampilkan di sini setelah data nyata tersedia."
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Penutup */}
      <section className="py-16 lg:py-24 bg-blue-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Mulai Mengontrol Kompliance Karyawan Anda
          </h2>
          <p className="text-blue-100 text-lg mb-8 max-w-2xl mx-auto">
            Bergabung dengan ratusan UKM yang sudah otomatiskan payroll & absensi mereka. Coba gratis 14 hari—tidak perlu kartu kredit.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center px-8 py-4 bg-white text-blue-600 text-lg font-semibold rounded-full hover:bg-blue-50 transition-colors"
            >
              Daftar Sekarang
            </Link>
            <a
              href="https://wa.me/628xxxxx?text=Halo%20Tim%20Flexy%20HRMS,%20saya%20ingin%20tanyakan%20tentang%20solusi%20HRM"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-8 py-4 border-2 border-white text-white text-lg font-semibold rounded-full hover:bg-white/10 transition-colors"
            >
              WhatsApp Sales
            </a>
          </div>
        </div>
      </section>

      {/* Floating WhatsApp Button */}
      <a
        href="https://wa.me/628xxxxx?text=Halo%20Tim%20Flexy%20HRMS,%20saya%20ingin%20tanyakan%20tentang%20fitur"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-6 right-6 w-14 h-14 bg-green-500 rounded-full flex items-center justify-center shadow-lg hover:bg-green-600 transition-colors z-50"
        aria-label="Hubungi via WhatsApp"
      >
        <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      </a>
    </main>
  );
}