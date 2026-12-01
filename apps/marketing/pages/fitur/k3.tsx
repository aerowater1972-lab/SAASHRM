import Link from 'next/link';

export const metadata = {
  title: 'K3 & Employee Relations - Flexy HRM',
  description: 'K3, surat peringatan, pengaduan, LKS Bipartit, insiden kerja, APD.',
};

export default function K3Page() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">K3 & Employee Relations</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Surat peringatan, LKS Bipartit, pengaduan insiden kerja, APD. 
          </p>
        </div>
      </section>

      <section className="pt-4 pb-8">
        <div className="container-max">
          <img
            src="/screenshot-k3.svg"
            alt="Dashboard K3 menampilkan insiden kerja, kepatuhan APD, dan LKS Bipartit"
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
              { title: 'Surat Peringatan', desc: 'SP otomatis dengan template, approval workflow, dan tracking status', icon: '📋' },
              { title: 'LKS Bipartit', desc: 'Perundingan bipartit antara pengusaha dan karyawan', icon: '🤝' },
              { title: 'Pengaduan', desc: 'Sistem pengaduan karyawan dengan tracking dan resolusi', icon: '📢' },
              { title: 'Insiden Kerja', desc: 'Laporan insiden kerja dengan investigasi dan tindak lanjut', icon: '⚠️' },
              { title: 'APD', desc: 'Manajemen APD (Alat Pelindung Diri) dan distribusi', icon: '🦺' },
              { title: 'Audit Trail', desc: 'Setiap aktivitas tercatat dengan timestamp dan user', icon: '📝' },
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
