import Link from 'next/link';

export const metadata = {
  title: 'Rekrutmen - Flexy HRM',
  description: 'Rekrutmen: lowongan, kandidat, onboarding, konversi kandidat ke karyawan.',
};

export default function RekrutmenPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Rekrutmen</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Lowongan, kandidat, onboarding, konversi kandidat ke karyawan. 
          </p>
        </div>
      </section>

      <section className="pt-4 pb-8">
        <div className="container-max">
          <img
            src="/screenshot-rekrutmen.svg"
            alt="Pipeline rekrutmen dengan tahapan applied, screening, interview, dan offer"
            width={720}
            height={480}
            className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
          />
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: 'Lowongan Pekerjaan', desc: 'Buat dan kelola lowongan pekerjaan dengan template', icon: '📋' },
              { title: 'Kandidat', desc: 'Tracking kandidat dari lamaran hingga onboarding', icon: '👤' },
              { title: 'Onboarding', desc: 'Checklist onboarding karyawan baru', icon: '✅' },
              { title: 'Konversi Kandidat', desc: 'Konversi kandidat yang diterima menjadi karyawan', icon: '🔄' },
              { title: 'Assessment', desc: 'Penilaian kandidat dengan scorecard', icon: '📊' },
              { title: 'Interview', desc: 'Jadwal interview dan feedback', icon: '💬' },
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
