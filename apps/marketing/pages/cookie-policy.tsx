import Link from 'next/link';
import { useTranslation } from '../lib/i18n';

export const metadata = {
  title: 'Cookie Policy - Flexy HRM',
  description: 'Cookie Policy untuk Flexy HRMS. Draf untuk review konsultan hukum.',
};

export default function CookiePolicyPage() {
  const { t } = useTranslation();

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Cookie Policy</h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Draf untuk review konsultan hukum.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max max-w-3xl">
          <div className="prose prose-lg max-w-none text-gray-600">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">1. Pendahuluan</h2>
            <p className="mb-6">
              Halaman ini menjelaskan penggunaan cookie dan teknologi tracking serupa di situs web dan aplikasi Flexy HRMS.
            </p>

            <h2 className="text-2xl font-bold text-gray-900 mb-4">2. Jenis Cookie yang Kami Gunakan</h2>
            <h3 className="text-lg font-semibold text-gray-800 mb-2">2.1 Cookie Yang Wajib (Strictly Necessary)</h3>
            <ul className="list-disc pl-6 mb-4 space-y-2">
              <li>Cookie yang memungkinkan navigasi di antara halaman dan penggunaan fitur dasar.</li>
            </ul>

            <h3 className="text-lg font-semibold text-gray-800 mb-2">2.2 Cookie Performa (Performance)</h3>
            <ul className="list-disc pl-6 mb-4 space-y-2">
              <li>Cookie yang memungkinkan kami menghitung jumlah kunjungan dan sumber lalu lintas agar kami bisa mengukur dan meningkatkan performa situs kami.</li>
            </ul>

            <h3 className="text-lg font-semibold text-gray-800 mb-2">2.3 Fungsionalitas Cookie</h3>
            <ul className="list-disc pl-6 mb-4 space-y-2">
              <li>Cookie yang mengaktifkan fitur-fungsi yang mempermudah pengalaman seperti menyimpan preferensi pengunjung.</li>
            </ul>

            <h3 className="text-lg font-semibold text-gray-800 mb-2">2.4 Cookie Targeting & Iklan</h3>
            <ul className="list-disc pl-6 mb-4 space-y-2">
              <li>Cookie yang digunakan untuk menampilkan iklan yang lebih relevan bagi Anda dan mengukur efektivitas kampanye iklan.</li>
            </ul>

            <h2 className="text-2xl font-bold text-gray-900 mb-4">3. Cookie Dari Pihak Ketiga</h2>
            <p className="mb-6">
              Kami mungkin menggunakan layanan analitik dari pihak ketiga yang mungkin menyetel cookie di perangkat Anda. Layanan pihak ketiga ini memiliki kebijakan privasi mereka sendiri.
            </p>

            <h2 className="text-2xl font-bold text-gray-900 mb-4">4. Mengelola Cookie</h2>
            <p className="mb-6">
              Anda dapat mengontrol cookie melalui pengaturan browser Anda. Anda dapat menghapus cookie yang sudah disetel dan mengonfigurasi browser Anda untuk menolak pengaturan cookie di masa depan. Perlu dicatat bahwa penghapusan cookie atau penolakan pada cookie kemungkinan mempengaruhi fitur atau area tertentu situs kami.
            </p>

            <h3 className="text-lg font-semibold text-gray-800 mb-2">4.1 Browser Settings</h3>
            <ul className="list-disc pl-6 mb-4 space-y-2">
              <li>Chrome: Settings > Privacy and security > Cookies and other site data</li>
              <li>Firefox: Options > Privacy & Security > Cookies and Site Data</li>
              <li>Safari: Preferences > Privacy > Manage Website Data</li>
              <li>Edge: Settings > Cookies and site permissions</li>
            </ul>

            <h2 className="text-2xl font-bold text-gray-900 mb-4">5. Daftar Cookie</h2>
            <p className="mb-6">
              Daftar cookie yang digunakan Flexy HRMS akan dimasukkan di sini oleh tim pengembangan setelah implementasi lengkap.
            </p>

            <div className="mt-8 p-6 rounded-2xl bg-gray-100 text-sm text-gray-600">
              <p><strong>DISCLAIMER:</strong> Halaman ini adalah <em>draf</em> untuk review konsultan hukum. <strong>[ISI DATA NYATA] — perlu review legal sebelum resmi.</strong> Klaim mengenai cookie harus disesuaikan dengan implementasi teknis yang sebenarnya.</p>
            </div>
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