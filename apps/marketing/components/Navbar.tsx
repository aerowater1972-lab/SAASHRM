import Link from 'next/link';
import { useState } from 'react';
import LanguageSwitcher from './LanguageSwitcher';
import { useTranslation } from '../lib/i18n';

export default function Navbar() {
  const { t } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const navigation = [
    {
      name: t('nav.services'),
      href: '/fitur',
      dropdown: [
        { name: t('nav.attendance'), href: '/fitur/absensi', desc: 'Liveness, anti fake-GPS, shift' },
        { name: t('nav.payroll'), href: '/fitur/payroll', desc: 'e-Bupot, UMK/MP, slip gaji' },
        { name: t('nav.hrAdmin'), href: '/fitur/hr', desc: 'Karyawan, cuti, lembur, K3' },
        { name: t('nav.k3'), href: '/fitur/k3', desc: 'Surat peringatan, LKS Bipartit' },
        { name: t('nav.recruitment'), href: '/fitur/rekrutmen', desc: 'Lowongan, kandidat, onboarding' },
        { name: t('nav.performance'), href: '/fitur/performance', desc: 'OKR, 360°, IDP' },
        { name: t('nav.ess'), href: '/fitur/ess', desc: 'Self-service web & mobile' },
      ],
    },
    {
      name: t('nav.businessSolutions'),
      href: '/solusi',
      dropdown: [
        { name: t('nav.plantation'), href: '/solusi/perkebunan', desc: 'Absensi lahan + anti fake-GPS' },
        { name: t('nav.servicesCompany'), href: '/solusi/jasa', desc: 'Absensi kantor + SSO SAML2' },
        { name: t('nav.startup'), href: '/solusi/startup', desc: 'Skalasi dari 5 karyawan' },
        { name: t('nav.retail'), href: '/solusi/retail', desc: 'Multi-cabang + inventory' },
      ],
    },
    { name: t('nav.pricing'), href: '/harga' },
    { name: t('nav.contactUs'), href: '/hubungi-sales' },
    {
      name: t('nav.additional'),
      href: '/tambahan',
      dropdown: [
        { name: t('nav.companyInfo'), href: '/tentang-kami', desc: 'Tentang Flexy HRM' },
        { name: t('nav.faq'), href: '/faq', desc: 'Pertanyaan yang sering diajukan' },
        { name: t('nav.careers'), href: '/karir', desc: 'Bergabung dengan tim kami' },
        { name: t('nav.security'), href: '/keamanan', desc: 'Enkripsi, RBAC, audit log' },
        { name: t('nav.blog'), href: '/blog', desc: 'Artikel & panduan' },
      ],
    },
  ];

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-200">
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 lg:h-20">
          {/* Logo */}
          <Link href="/" className="flex items-center flex-shrink-0">
            <span className="text-2xl font-bold text-blue-600">Flexy</span>
            <span className="text-2xl font-bold text-gray-900">HRM</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center space-x-1">
            {navigation.map((item) => (
              <div
                key={item.name}
                className="relative"
                onMouseEnter={() => item.dropdown && setOpenDropdown(item.name)}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <Link
                  href={item.href}
                  className="px-4 py-2 text-gray-700 hover:text-blue-600 font-medium transition-colors flex items-center gap-1 rounded-lg hover:bg-gray-50"
                >
                  {item.name}
                  {item.dropdown && (
                    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  )}
                </Link>
                {item.dropdown && openDropdown === item.name && (
                  <div className="absolute top-full left-0 mt-1 w-72 bg-white rounded-xl shadow-xl border border-gray-200 py-2 z-50">
                    {item.dropdown.map((sub) => (
                      <Link
                        key={sub.name}
                        href={sub.href}
                        className="flex items-start px-4 py-3 hover:bg-blue-50 transition-colors group"
                      >
                        <div>
                          <div className="text-sm font-medium text-gray-900 group-hover:text-blue-600 transition-colors">
                            {sub.name}
                          </div>
                          {sub.desc && (
                            <div className="text-xs text-gray-500 mt-0.5">
                              {sub.desc}
                            </div>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* CTA Buttons */}
          <div className="hidden lg:flex items-center space-x-3">
            <LanguageSwitcher />
            <Link
              href="/login"
              className="px-4 py-2 text-gray-700 hover:text-blue-600 font-medium transition-colors"
            >
              {t('common.login')}
            </Link>
            <Link
              href="/signup"
              className="px-6 py-2.5 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25"
            >
              {t('common.signup')}
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            className="lg:hidden p-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-gray-200 bg-white">
            <div className="py-4 space-y-1">
              {navigation.map((item) => (
                <div key={item.name}>
                  <Link
                    href={item.href}
                    className="block px-4 py-3 text-gray-700 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors font-medium"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {item.name}
                  </Link>
                  {item.dropdown && (
                    <div className="pl-4 space-y-1 mb-2">
                      {item.dropdown.map((sub) => (
                        <Link
                          key={sub.name}
                          href={sub.href}
                          className="block px-4 py-2 text-gray-600 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors text-sm"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div className="pt-4 border-t border-gray-200 space-y-2 px-4">
                <div className="flex justify-center mb-4">
                  <LanguageSwitcher />
                </div>
                <Link
                  href="/login"
                  className="block px-4 py-2 text-gray-700 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors font-medium"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {t('common.login')}
                </Link>
                <Link
                  href="/signup"
                  className="block px-4 py-2.5 bg-blue-600 text-white font-semibold rounded-full text-center hover:bg-blue-700 transition-colors"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {t('common.signup')}
                </Link>
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}