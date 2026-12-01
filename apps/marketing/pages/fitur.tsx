import Link from 'next/link';
import { useTranslation } from '../lib/i18n';

export const metadata = {
  title: 'Fitur - Flexy HRM',
  description: 'Lengkap fitur HRM multi-tenant: absensi, payroll, HR admin, K3, rekrutmen, performance, ESS.',
};

export default function FiturPage() {
  const { t } = useTranslation();

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">
            {t('nav.services')}
          </h1>
          <p className="text-lg text-gray-600 max-w-2xl">
            {t('home.featuresTitle')} - Semua yang Anda butuhkan untuk manajemen HR yang komprehensif.
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { title: t('home.attendanceTitle'), desc: t('home.attendanceDesc'), href: '/fitur/absensi', icon: '📋' },
              { title: t('home.payrollTitle'), desc: t('home.payrollDesc'), href: '/fitur/payroll', icon: '💰' },
              { title: t('home.hrTitle'), desc: t('home.hrDesc'), href: '/fitur/hr', icon: '👥' },
              { title: t('nav.k3'), desc: 'Surat peringatan, LKS Bipartit, pengaduan, APD', href: '/fitur/k3', icon: '🦺' },
              { title: t('nav.recruitment'), desc: 'Lowongan, kandidat, onboarding, konversi', href: '/fitur/rekrutmen', icon: '📋' },
              { title: t('nav.performance'), desc: 'OKR, 360°, IDP, review cycle, calibration', href: '/fitur/performance', icon: '📊' },
              { title: t('nav.ess'), desc: 'Self-service web & mobile, clock-in mobile', href: '/fitur/ess', icon: '📱' },
            ].map((feat, i) => (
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