import Link from 'next/link';

export const metadata = {
  title: 'Tentang Kami - Flexy HRM',
  description: 'Informasi perusahaan Flexy HRM.',
};

export default function TentangKamiPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Tentang Flexy HRM</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Flexy HRM adalah HRM multi-tenant SaaS yang dibangun khusus untuk UKM-Menengah Indonesia.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max max-w-3xl">
          <div className="prose prose-lg max-w-none text-gray-600">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Visi</h2>
            <p className="mb-6">
              Menjadi platform HRM terpercaya untuk UKM-Menengah Indonesia yang menyediakan kompliance otomatis dan skalabilitas tanpa berganti platform.
            </p>

            <h2 className="text-2xl font-bold text-gray-900 mb-4">Misi</h2>
            <ul className="list-disc pl-6 mb-6 space-y-2">
              <li>Menyediakan solusi HRM yang mudah digunakan dan terjangkau</li>
              <li>Memastikan kompliance regulasi (PPh 21, UMK/MP, UU PDP) otomatis</li>
              <li>Memberikan skalabilitas dari 50 hingga 500+ karyawan di satu tenant</li>
              <li>Menjaga keamanan data biometrik dengan enkripsi AES-256-GCM</li>
            </ul>

            <h2 className="text-2xl font-bold text-gray-900 mb-4">Keunggulan</h2>
            <ul className="list-disc pl-6 mb-6 space-y-2">
              <li>Anti fake-GPS + liveness backend (validasi di server)</li>
              <li>e-Bupot PPh 21 TER otomatis (PMK 168/2023)</li>
              <li>UMK/MP per provinsi/kabupaten</li>
              <li>RBAC granular (module:action)</li>
              <li>Audit log terintegrasi</li>
              <li>SSO SAML2</li>
              <li>Enkripsi AES-256-GCM + AWS KMS</li>
            </ul>

            <div className="mt-8 p-6 rounded-2xl bg-gray-100 text-sm text-gray-600">
              <p><strong>DISCLAIMER:</strong> Informasi perusahaan ini adalah draf. <strong>[ISI DATA NYATA] — perlu review sebelum resmi.</strong></p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}