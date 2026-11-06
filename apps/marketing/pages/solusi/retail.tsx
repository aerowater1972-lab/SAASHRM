import Link from 'next/link';

export const metadata = {
  title: 'Solusi Retail - Flexy HRM',
  description: 'Solusi HRM untuk retail: multi-cabang, inventory, absensi multi-lokasi.',
};

export default function RetailPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Solusi untuk Retail</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Multi-cabang, inventory, absensi multi-lokasi. Kelola karyawan di banyak outlet dari satu dashboard.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'Multi-cabang', desc: 'Kelola banyak outlet dari satu dashboard', icon: '🏪' },
              { title: 'Absensi Multi-lokasi', desc: 'Clock-in di setiap outlet dengan GPS', icon: '📍' },
              { title: 'Shift Management', desc: 'Jadwal shift per outlet', icon: '📅' },
              { title: 'Payroll per Outlet', desc: 'Gaji dan kompensasi per outlet', icon: '💰' },
              { title: 'Transfer Karyawan', desc: 'Mutasi karyawan antar outlet', icon: '🔄' },
              { title: 'Laporan per Outlet', desc: 'Laporan kehadiran dan payroll per outlet', icon: '📊' },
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