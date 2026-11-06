import Link from 'next/link';

export const metadata = {
  title: 'Solusi Bisnis - Flexy HRM',
  description: 'Solusi HRM untuk berbagai industri: perkebunan, jasa, startup, retail.',
};

export default function SolusiPage() {
  const solutions = [
    { title: 'Perkebunan / Lahan', desc: 'Absensi lahan + anti fake-GPS + liveness backend', href: '/solusi/perkebunan', icon: '🌾' },
    { title: 'Perusahaan Jasa', desc: 'Absensi kantor + SSO SAML2 + employee self-service', href: '/solusi/jasa', icon: '🏢' },
    { title: 'Startup Teknologi', desc: 'Skalasi dari 5 karyawan, fitur modular', href: '/solusi/startup', icon: '🚀' },
    { title: 'Retail', desc: 'Multi-cabang + inventory + absensi multi-lokasi', href: '/solusi/retail', icon: '🏪' },
  ];

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Solusi Bisnis</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Flexy HRM dirancang untuk berbagai industri. Pilih solusi yang sesuai dengan bisnis Anda.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 gap-8">
            {solutions.map((sol, i) => (
              <Link key={i} href={sol.href} className="card block hover:border-blue-300">
                <div className="text-4xl mb-4">{sol.icon}</div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{sol.title}</h3>
                <p className="text-gray-600">{sol.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}