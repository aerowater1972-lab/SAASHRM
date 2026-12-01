import Link from 'next/link';

export const metadata = {
  title: 'HR Administration - Flexy HRM',
  description: 'Kelola karyawan, cuti, lembur, surat peringatan, K3 & LKS Bipartit.',
};

export default function HRPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">HR Administration</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Kelola karyawan, cuti, lembur, surat peringatan, K3 & LKS Bipartit. 
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Kelola Karyawan</h2>
              <p className="text-gray-600 mb-4">Import CSV, daftar/edit/non-aktif karyawan.  (create, findAll, update, remove)</p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Import CSV karyawan</span></li>
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Daftar, edit, non-aktif karyawan</span></li>
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Generate Employee ID otomatis (EMP#####)</span></li>
              </ul>
            </div>
            <div className="relative">
              <img
                src="/screenshot-hr-directory.svg"
                alt="Direktori karyawan dengan data departemen dan status kepegawaian"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div className="relative order-2 lg:order-1">
              <img
                src="/screenshot-hr-leave.svg"
                alt="Antrian persetujuan cuti dan lembur beserta saldo cuti karyawan"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
            <div className="order-1 lg:order-2">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Cuti & Lembur</h2>
              <p className="text-gray-600 mb-4">Pengajuan, persetujuan manajer, tracking. </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Cuti tahunan, cuti sakit, cuti khusus</span></li>
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Persetujuan manajer & otomated tracking</span></li>
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Lembur sesuai PP 35/2021</span></li>
              </ul>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Surat Peringatan & K3</h2>
              <p className="text-gray-600 mb-4">LKS Bipartit, pengaduan insiden kerja, APD. </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Surat peringatan (SP) otomatis</span></li>
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>LKS Bipartit (perundingan bipartit)</span></li>
                <li className="flex items-start gap-2"><svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg><span>Pengaduan insiden kerja & APD</span></li>
              </ul>
            </div>
            <div className="relative">
              <img
                src="/screenshot-hr-disciplinary.svg"
                alt="Daftar surat peringatan dan alur penanganan kasus disiplin"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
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
