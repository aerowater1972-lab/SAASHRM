import Link from 'next/link';

export const metadata = {
  title: 'Blog - Flexy HRM',
  description: 'Artikel dan panduan tentang HRM, payroll, dan kompliance.',
};

export default function BlogPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Blog</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Artikel dan panduan tentang HRM, payroll, dan kompliance.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="text-center py-16">
            <p className="text-gray-600 text-lg mb-4">
              <strong>[ISI DATA NYATA] — Artikel blog akan ditampilkan di sini setelah konten tersedia.</strong>
            </p>
            <p className="text-gray-500">
              Rencana: 30 artikel pertama terencana (lihat strategy.md)
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}