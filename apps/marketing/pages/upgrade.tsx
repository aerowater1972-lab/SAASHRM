import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '../lib/i18n';

export const metadata = {
  title: 'Upgrade Paket - Flexy HRM',
  description: 'Upgrade dari trial ke paket berbayar Flexy HRMS.',
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function UpgradePage() {
  const { t } = useTranslation();
  const [tenantId, setTenantId] = useState('');
  const [planCode, setPlanCode] = useState('PROFESSIONAL');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/v1/auth/upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, planCode, billingCycle }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Upgrade gagal');
      }

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upgrade gagal. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <main className="min-h-screen bg-white">
        <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
          <div className="container-max text-center">
            <div className="max-w-md mx-auto">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-4">Upgrade Berhasil!</h1>
              <p className="text-gray-600 mb-8">
                Tenant Anda telah diupgrade ke paket {planCode}. Selamat menggunakan Flexy HRMS!
              </p>
              <Link href="/" className="inline-flex items-center justify-center px-8 py-4 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors">
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <div className="max-w-2xl mx-auto">
            <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
              Upgrade ke Paket Berbayar
            </h1>
            <p className="text-lg text-gray-600 mb-8 text-center">
              Upgrade dari trial ke paket berbayar untuk melanjutkan penggunaan Flexy HRMS.
            </p>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
              <form onSubmit={handleUpgrade} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Tenant ID
                  </label>
                  <input
                    type="text"
                    required
                    value={tenantId}
                    onChange={(e) => setTenantId(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                    placeholder="contoh-perusahaan"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Pilih Paket
                  </label>
                  <select
                    value={planCode}
                    onChange={(e) => setPlanCode(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  >
                    <option value="STANDARD">Basic (50 karyawan)</option>
                    <option value="PROFESSIONAL">Pro (200 karyawan)</option>
                    <option value="ENTERPRISE">Premium (500+ karyawan)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Siklus Billing
                  </label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as 'MONTHLY' | 'ANNUAL')}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  >
                    <option value="MONTHLY">Bulanan</option>
                    <option value="ANNUAL">Tahunan (hemat 30%)</option>
                  </select>
                </div>
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading || !tenantId.trim()}
                  className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50"
                >
                  {loading ? t('common.loading') : 'Upgrade Sekarang'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}