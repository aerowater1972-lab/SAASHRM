import Link from 'next/link';

export const metadata = {
  title: 'Solusi Startup Teknologi - Flexy HRM',
  description: 'Solusi HRM untuk startup: skalasi dari 5 karyawan, fitur modular, kompliance dari hari pertama.',
};

export default function StartupPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Solusi untuk Startup Teknologi</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Skalasi dari 5 karyawan, fitur modular, kompliance dari hari pertama. Tanpa berganti platform.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'Skalasi Cepat', desc: 'Mulai dari 5 karyawan, skalasi hingga 200+ tanpa berganti platform', icon: '📈' },
              { title: 'Fitur Modular', desc: 'Aktifkan fitur sesuai kebutuhan, bayar sesuai penggunaan', icon: '🧩' },
              { title: 'Kompliance Hari Pertama', desc: 'PPh 21, BPJS, UMK/MP otomatis sejak hari pertama', icon: '✅' },
              { title: 'SSO SAML2', desc: 'Integrasi dengan Google Workspace, Microsoft 365', icon: '🔐' },
              { title: 'API Access', desc: 'Integrasi dengan sistem internal via API', icon: '🔗' },
              { title: 'Developer Friendly', desc: 'Dokumentasi API lengkap, webhook support', icon: '💻' },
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