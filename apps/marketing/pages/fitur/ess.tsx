import Link from 'next/link';

export const metadata = {
  title: 'ESS & Mobile - Flexy HRM',
  description: 'Employee Self-Service web & mobile, clock-in via mobile app.',
};

export default function ESSPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">ESS & Mobile</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Employee Self-Service web & mobile, clock-in via mobile app. 
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'ESS Web', desc: 'Employee Self-Service via browser', icon: '🌐' },
              { title: 'ESS Mobile', desc: 'Aplikasi mobile untuk karyawan (Expo)', icon: '📱' },
              { title: 'Clock-in Mobile', desc: 'Absensi via mobile app dengan liveness', icon: '⏰' },
              { title: 'Profil Karyawan', desc: 'Update profil, dokumen, dan data pribadi', icon: '👤' },
              { title: 'Pengajuan Cuti', desc: 'Ajukan cuti dari mobile', icon: '🏖️' },
              { title: 'Lihat Slip Gaji', desc: 'Akses slip gaji dari mobile', icon: '💰' },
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