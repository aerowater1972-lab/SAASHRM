import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useTranslation } from '../lib/i18n';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export const metadata = {
  title: 'Harga - Flexy HRM',
  description: 'Paket langganan Flexy HRM: Basic, Pro, Premium — per karyawan per bulan.',
};

export default function HargaPage() {
  const { t } = useTranslation();
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        // Read plans from API publik read-only (single source of truth)
        const response = await fetch(`${API_BASE}/api/v1/auth/plans`);
        if (response.ok) {
          const data = await response.json();
          setPlans(data.map((p: any) => ({
            ...p,
            popular: p.code === 'PROFESSIONAL',
            features: p.code === 'STANDARD' 
              ? ['Absensi & Kehadiran', 'Dasbor Karyawan', 'Lembur PP 35/2021']
              : p.code === 'PROFESSIONAL'
              ? ['Absensi & Kehadiran', 'Payroll & Pajak', 'e-Bupot PPh 21', 'UMK/MP']
              : ['Absensi & Kehadiran', 'Payroll & Pajak', 'e-Bupot PPh 21', 'UMK/MP', 'SSO SAML2', 'Dukungan Penuh'],
          })));
        } else {
          // Fallback to mock data
          setPlans([
            { id: 'basic', name: 'Basic', code: 'STANDARD', priceMonthly: 50000, priceAnnual: 500000, maxEmployees: 50, features: ['Absensi & Kehadiran', 'Dasbor Karyawan', 'Lembur PP 35/2021'], popular: false },
            { id: 'pro', name: 'Pro', code: 'PROFESSIONAL', priceMonthly: 100000, priceAnnual: 1000000, maxEmployees: 200, features: ['Absensi & Kehadiran', 'Payroll & Pajak', 'e-Bupot PPh 21', 'UMK/MP'], popular: true },
            { id: 'premium', name: 'Premium', code: 'ENTERPRISE', priceMonthly: 150000, priceAnnual: 1500000, maxEmployees: 500, features: ['Absensi & Kehadiran', 'Payroll & Pajak', 'e-Bupot PPh 21', 'UMK/MP', 'SSO SAML2', 'Dukungan Penuh'], popular: false },
          ]);
        }
      } catch (error) {
        console.error('Gagal memuat paket:', error);
        setPlans([
          { id: 'basic', name: 'Basic', code: 'STANDARD', priceMonthly: 50000, priceAnnual: 500000, maxEmployees: 50, features: ['Absensi & Kehadiran', 'Dasbor Karyawan', 'Lembur PP 35/2021'], popular: false },
          { id: 'pro', name: 'Pro', code: 'PROFESSIONAL', priceMonthly: 100000, priceAnnual: 1000000, maxEmployees: 200, features: ['Absensi & Kehadiran', 'Payroll & Pajak', 'e-Bupot PPh 21', 'UMK/MP'], popular: true },
          { id: 'premium', name: 'Premium', code: 'ENTERPRISE', priceMonthly: 150000, priceAnnual: 1500000, maxEmployees: 500, features: ['Absensi & Kehadiran', 'Payroll & Pajak', 'e-Bupot PPh 21', 'UMK/MP', 'SSO SAML2', 'Dukungan Penuh'], popular: false },
        ]);
      } finally {
        setLoading(false);
      }
    };
    fetchPlans();
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4">
            {t('pricing.title')}
          </h1>
          <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto">
            {t('pricing.subtitle')}
          </p>
        </div>
      </section>

      <section className="section-padding">
        <div className="container-max">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`relative p-8 rounded-2xl border-2 transition-all ${
                  plan.popular
                    ? 'border-blue-600 shadow-xl scale-105 bg-white'
                    : 'border-gray-200 bg-white hover:border-blue-300'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                    <span className="bg-blue-600 text-white text-sm font-semibold px-4 py-1 rounded-full">
                      {t('pricing.mostPopular')}
                    </span>
                  </div>
                )}
                <h2 className="text-2xl font-bold text-gray-900 mb-2">{plan.name}</h2>
                <p className="text-gray-500 text-sm mb-6">{plan.code}</p>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-gray-900">
                    Rp {plan.priceMonthly.toLocaleString('id-ID')}
                  </span>
                  <span className="text-gray-500">/bln</span>
                </div>
                <p className="text-gray-600 text-sm mb-6">
                  {t('pricing.maxEmployees', { count: plan.maxEmployees })}
                </p>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((feat: string, i: number) => (
                    <li key={i} className="flex items-start gap-3">
                      <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="text-gray-600 text-sm">{feat}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/signup?plan=${plan.id}`}
                  className={`block w-full text-center py-3 px-6 font-semibold rounded-full transition-colors ${
                    plan.popular
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  {t('pricing.startFree')}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="section-padding bg-gray-50">
        <div className="container-max max-w-3xl">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">
            Pertanyaan yang Sering Diajukan
          </h2>
          <div className="space-y-4">
            {[
              { q: 'Apakah data biometrik kami aman?', a: 'Dienkripsi AES-256-GCM di RDS, kunci dikelola KMS, dilindungi anti fake-GPS + liveness backend.' },
              { q: 'Apakah sesuai UU PDP No. 27/2022?', a: 'Ya, kami mengimplementasikan prinsip pemrosesan data minimal, consent tertulis, enkripsi at-rest, dan audit log yang tidak bisa diubah.' },
              { q: 'Apakah bisa digunakan untuk perusahaan 50 karyawan?', a: 'Ya, dikileng desain untuk UKM-Menengah, skalasi hingga 500+ karyawan di satu tenant tanpa berganti platform.' },
              { q: 'Bagaimana dengan e-Bupot PPh 21?', a: 'Dihitung otomatis sesuai PMK 168/2023, format file siap kirim ke pajak.' },
              { q: 'Apa yang terjadi saat trial berakhir?', a: 'Baca-only mode, data tidak dihapus, upgrade ke paket berbayar untuk melanjutkan.' },
              { q: 'Apakah ada kontrak jangka panjang?', a: 'Tidak ada kontrak paksa, bulan-bulan boleh cancel, fitur diaktifkan/matikan dari Platform Console.' },
            ].map((faq, i) => (
              <details key={i} className="group bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <summary className="flex items-center justify-between p-6 cursor-pointer font-semibold text-gray-900 hover:bg-gray-50 transition-colors">
                  {faq.q}
                  <svg className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <div className="px-6 pb-6 text-gray-600">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Disclaimer */}
      <section className="py-8 px-4 sm:px-6 lg:px-8 border-t border-gray-200">
        <div className="container-max">
          <p className="text-center text-sm text-gray-500">
            {t('pricing.disclaimer')}
          </p>
        </div>
      </section>

      {/* Floating WhatsApp Button */}
      <a
        href="https://wa.me/628xxxxx?text=Halo%20Tim%20Flexy%20HRMS,%20saya%20ingin%20tanyakan%20tentang%20fitur"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-6 right-6 w-14 h-14 bg-green-500 rounded-full flex items-center justify-center shadow-lg hover:bg-green-600 transition-colors z-50"
        aria-label="Hubungi via WhatsApp"
      >
        <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 24 24">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      </a>
    </main>
  );
}