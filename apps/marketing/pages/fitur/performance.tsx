import Link from 'next/link';

export const metadata = {
  title: 'Performance & Talent - Flexy HRM',
  description: 'Performance: OKR, 360° feedback, IDP, review cycle, calibration.',
};

export default function PerformancePage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Performance & Talent</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            OKR, 360° feedback, IDP, review cycle, calibration. 
          </p>
        </div>
      </section>

      <section className="pt-4 pb-8">
        <div className="container-max">
          <img
            src="/screenshot-performance.svg"
            alt="9-box matrix dan progres review cycle performance karyawan"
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
              { title: 'OKR', desc: 'Objective & Key Results untuk goal setting', icon: '🎯' },
              { title: '360° Feedback', desc: 'Feedback multi-sumber dari atasan, rekan, dan bawahan', icon: '🔄' },
              { title: 'IDP', desc: 'Individual Development Plan untuk pengembangan karyawan', icon: '📈' },
              { title: 'Review Cycle', desc: 'Siklus review performa berkala', icon: '📅' },
              { title: 'Calibration', desc: 'Kalibrasi penilaian antar manajer', icon: '⚖️' },
              { title: '9-Box Matrix', desc: 'Matriks talent 9-box untuk succession planning', icon: '📊' },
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
