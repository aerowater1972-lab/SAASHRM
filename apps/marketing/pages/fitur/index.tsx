import Link from 'next/link';

export const metadata = {
  title: 'Fitur - Flexy HRM',
  description: 'Lengkap fitur HRM multi-tenant: absensi, payroll, HR admin, K3, rekrutmen, performance, ESS.',
};

const features = [
  { title: 'Absensi & Kehadiran', desc: 'Liveness, anti fake-GPS, shift, lembur PP 35/2021', href: '/fitur/absensi', icon: '📋' },
  { title: 'Payroll & Pajak', desc: 'e-Bupot PPh 21, kalkulator PPh 21, UMK/MP, slip gaji', href: '/fitur/payroll', icon: '💰' },
  { title: 'HR Administration', desc: 'Karyawan, cuti, lembur, surat peringatan, K3', href: '/fitur/hr', icon: '👥' },
  { title: 'K3 & Employee Relations', desc: 'Surat peringatan, LKS Bipartit, pengaduan, APD', href: '/fitur/k3', icon: '🦺' },
  { title: 'Rekrutmen', desc: 'Lowongan, kandidat, onboarding, konversi', href: '/fitur/rekrutmen', icon: '📋' },
  { title: 'Performance & Talent', desc: 'OKR, 360°, IDP, review cycle, calibration', href: '/fitur/performance', icon: '📊' },
  { title: 'ESS & Mobile', desc: 'Self-service web & mobile, clock-in mobile', href: '/fitur/ess', icon: '📱' },
];

export default function FiturHubPage() {
  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">Fitur Utama</h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            Semua yang Anda butuhkan untuk manajemen HR yang komprehensif dan kompliance Indonesia.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feat, i) => (
              <Link key={i} href={feat.href} className="card block hover:border-blue-300">
                <div className="text-3xl mb-4">{feat.icon}</div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{feat.title}</h3>
                <p className="text-gray-600">{feat.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}