import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '../lib/i18n';

export const metadata = {
  title: 'Login - Flexy HRM',
  description: 'Masuk ke Flexy HRMS dengan slug tenant Anda.',
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function LoginPage() {
  const { t } = useTranslation();
  const [slug, setSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tenantInfo, setTenantInfo] = useState<any>(null);
  const [checking, setChecking] = useState(false);

  const checkTenant = async (tenantSlug: string) => {
    setChecking(true);
    try {
      const response = await fetch(`${API_BASE}/api/v1/auth/check-tenant?tenantId=${tenantSlug}`);
      const data = await response.json();
      setTenantInfo(data);
      return data;
    } catch {
      setTenantInfo(null);
      return null;
    } finally {
      setChecking(false);
    }
  };

  const handleSlugChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSlug(value);
    setError('');
    setTenantInfo(null);

    // Debounced tenant check
    const cleanSlug = value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (cleanSlug.length >= 3) {
      await checkTenant(cleanSlug);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug.trim()) return;

    setLoading(true);
    setError('');

    try {
      const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      
      if (cleanSlug.length < 3) {
        setError('Slug tenant minimal 3 karakter');
        setLoading(false);
        return;
      }

      // Validate tenant exists
      const info = tenantInfo || await checkTenant(cleanSlug);
      if (!info || !info.exists) {
        setError('Tenant tidak ditemukan. Periksa slug Anda.');
        setLoading(false);
        return;
      }

      if (info.status === 'SUSPENDED') {
        setError('Tenant Anda dalam status SUSPENDED. Hubungi administrator.');
        setLoading(false);
        return;
      }

      if (info.status === 'EXPIRED') {
        setError('Trial Anda telah berakhir. Upgrade ke paket berbayar untuk melanjutkan.');
        setLoading(false);
        return;
      }

      // Redirect to login (or SSO if enabled)
      if (info.ssoEnabled) {
        window.location.href = `https://${cleanSlug}.flexy-hrms.com/sso/login`;
      } else {
        window.location.href = `https://${cleanSlug}.flexy-hrms.com/login`;
      }
    } catch (err) {
      setError('Gagal mengarahkan ke login. Coba lagi.');
      setLoading(false);
    }
  };

  const handleSSOLogin = () => {
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (cleanSlug.length >= 3) {
      window.location.href = `https://${cleanSlug}.flexy-hrms.com/sso/login`;
    }
  };

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <div className="max-w-md mx-auto">
            <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
              {t('auth.login')}
            </h1>
            <p className="text-lg text-gray-600 mb-8 text-center">
              {t('auth.enterTenantSlug')}
            </p>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('auth.tenantSlug')}
                  </label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={handleSlugChange}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                    placeholder="contoh-perusahaan"
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    Contoh: <code className="bg-gray-100 px-1 rounded">ud-mitra-mandiri</code> atau <code className="bg-gray-100 px-1 rounded">mitra.flexy-hrms.com</code>
                  </p>
                </div>
                {checking && (
                  <div className="text-sm text-gray-500 text-center">
                    Mengecek tenant...
                  </div>
                )}
                {tenantInfo && tenantInfo.exists && (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-green-600 text-sm">
                    Tenant ditemukan: {tenantInfo.status}
                    {tenantInfo.ssoEnabled && ' (SSO tersedia)'}
                  </div>
                )}
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading || !slug.trim() || checking}
                  className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? t('common.loading') : t('auth.login')}
                </button>

                {/* SSO SAML2 Button */}
                {tenantInfo && tenantInfo.exists && tenantInfo.ssoEnabled && (
                  <button
                    type="button"
                    onClick={handleSSOLogin}
                    className="w-full py-4 px-6 border-2 border-blue-600 text-blue-600 font-semibold rounded-full hover:bg-blue-50 transition-colors"
                  >
                    Masuk dengan SSO SAML2
                  </button>
                )}
              </form>
              <div className="mt-6 pt-6 border-t border-gray-200 text-center">
                <p className="text-sm text-gray-600">
                  Belum punya akun?{' '}
                  <Link href="/signup" className="font-medium text-blue-600 hover:underline">
                    {t('common.signup')}
                  </Link>
                </p>
              </div>
            </div>
          </div>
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