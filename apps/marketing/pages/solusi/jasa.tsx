import Link from 'next/link';

export const metadata = {
  title: 'Solusi Perusahaan Jasa - Flexy HRM',
  description: 'Solusi HRM untuk perusahaan jasa: absensi kantor + SSO SAML2 + employee self-service.',
};

export default function JasaPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Solusi untuk Perusahaan Jasa</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Absensi kantor + SSO SAML2 + employee self-service. Skalasi dari 10 hingga 200+ karyawan.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'Absensi Kantor', desc: 'Clock-in di kantor dengan verifikasi GPS', icon: '🏢' },
              { title: 'SSO SAML2', desc: 'Single Sign-On dengan domain perusahaan', icon: '🔐' },
              { title: 'Employee Self-Service', desc: 'Karyawan akses profil, cuti, slip gaji', icon: '👤' },
              { title: 'Payroll Otomatis', desc: 'Gaji, PPh 21, BPJS otomatis', icon: '💰' },
              { title: 'Cuti & Lembur', desc: 'Pengajuan, approval, tracking', icon: '🏖️' },
              { title: 'Audit Log', desc: 'Setiap aktivitas tercatat', icon: '📝' },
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