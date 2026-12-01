import Link from 'next/link';

export const metadata = {
  title: 'Absensi & Kehadiran - Flexy HRM',
  description: 'Fitur absensi dengan verifikasi liveness backend, anti fake-GPS, manajemen shift, dan lembur PP 35/2021.',
};

export default function AbsensiPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Absensi & Kehadiran</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Verifikasi liveness backend, anti fake-GPS, manajemen shift, dan lembur sesuai PP 35/2021. 
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Verifikasi Liveness Backend</h2>
              <p className="text-gray-600 mb-4">
                Validasi dilakukan di server, bukan hanya di klien. Karyawan harus melakukan liveness check (kedip, senyum, atau gerakan kepala) sebelum absensi diterima.
              </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Anti spoofing: foto statis ditolak</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Token liveness diikat ke employee (anti replay)</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Embedding dari sesi server menimpa embedding klien</span>
                </li>
              </ul>
            </div>
            <div className="relative">
              <img
                src="/screenshot-absensi-liveness.svg"
                alt="Tampilan verifikasi liveness dan clock-in karyawan di Flexy HRM"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div className="relative order-2 lg:order-1">
              <img
                src="/screenshot-absensi-geofence.svg"
                alt="Peta geofence dan validasi lokasi absensi di server"
                width={720}
                height={480}
                className="w-full h-auto rounded-2xl border border-gray-200 shadow-xl bg-gray-50"
              />
            </div>
            <div className="order-1 lg:order-2">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Anti fake-GPS</h2>
              <p className="text-gray-600 mb-4">
                Validasi lokasi dilakukan di server, bukan hanya di klien. Sistem mendeteksi dan menolak lokasi yang dimanipulasi.
              </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Validasi GPS di backend</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Deteksi mock location</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Radius validasi per lokasi kerja</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Manajemen Shift & Lembur</h2>
              <p className="text-gray-600 mb-4">
                Atur jadwal shift mingguan, lembur sesuai PP 35/2021, dan auto clock-out. 
              </p>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Jadwal shift mingguan & harian</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Lembur sesuai PP 35/2021 (maks 4 jam/hari)</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Auto clock-out setelah N menit (opsional)</span>
                </li>
                <li className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span>Vendor device push (Hikvision, ADMS/ISAPI)</span>
                </li>
              </ul>
            </div>
            <div className="relative">
              <img
                src="/screenshot-absensi-shift.svg"
                alt="Jadwal shift mingguan dan lembur karyawan di Flexy HRM"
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
