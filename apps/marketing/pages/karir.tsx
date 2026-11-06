import Link from 'next/link';

export const metadata = {
  title: 'Karir - Flexy HRM',
  description: 'Bergabung dengan tim Flexy HRM.',
};

export default function KarirPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Karir di Flexy HRM</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Bergabung dengan tim yang membangun solusi HRM untuk UKM-Menengah Indonesia.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max max-w-3xl">
          <div className="prose prose-lg max-w-none text-gray-600">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Lowongan Saat Ini</h2>
            <p className="mb-6">
              <strong>[ISI DATA NYATA] — Lowongan akan ditampilkan di sini setelah data nyata tersedia.</strong>
            </p>
            <p className="mb-6">
              Untuk saat ini, kami belum membuka lowongan resmi. Namun, jika Anda tertarik untuk bergabung, silakan kirim CV dan portfolio Anda ke:
            </p>
            <div className="p-6 rounded-2xl bg-gray-100">
              <p className="font-medium text-gray-900">Email: career@flexy-hrms.com</p>
              <p className="text-sm text-gray-600 mt-2">Subjek: [Posisi yang diminati] - [Nama Anda]</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}