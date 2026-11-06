import Link from 'next/link';

export const metadata = {
  title: 'Solusi Perkebunan - Flexy HRM',
  description: 'Solusi HRM untuk perkebunan: absensi lahan + anti fake-GPS + liveness backend + lembur PP 35/2021.',
};

export default function PerkebunanPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Solusi untuk Perkebunan / Lahan</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Absensi lahan + anti fake-GPS + liveness backend + lembur PP 35/2021. Skalasi dari 50 hingga 2000+ karyawan tanpa berganti platform.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'Absensi Lahan', desc: 'Clock-in di lokasi lahan dengan verifikasi GPS + liveness', icon: '🌾' },
              { title: 'Anti fake-GPS', desc: 'Validasi lokasi di server, tidak bisa dimanipulasi', icon: '📍' },
              { title: 'Liveness Backend', desc: 'Verifikasi wajah di server, anti spoofing', icon: '👤' },
              { title: 'Lembur PP 35/2021', desc: 'Perhitungan lembur sesuai regulasi', icon: '⏰' },
              { title: 'Multi-cabang', desc: 'Kelola banyak lokasi lahan dari satu dashboard', icon: '🏢' },
              { title: 'Payroll Otomatis', desc: 'Gaji, PPh 21, BPJS otomatis', icon: '💰' },
            ].map((item, i) => (
              <div key={i} className="card">
                <div className="text-3xl mb-4">{item.icon}</div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{item.title}</h3>
                <p className="text-gray-600">{item.desc}</p>
              </div>
            ))}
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