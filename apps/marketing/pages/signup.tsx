import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from '../lib/i18n';

export const metadata = {
  title: 'Daftar - Flexy HRM',
  description: 'Daftar trial gratis 14 hari di Flexy HRMS. Buat tenant, undang user, atur shift.',
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function SignupPage() {
  const { t } = useTranslation();
  const [step, setStep] = useState<'form' | 'verification' | 'setup'>('form');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeCount, setEmployeeCount] = useState('50');
  const [industry, setIndustry] = useState('');
  const [planCode, setPlanCode] = useState('STANDARD');
  const [slug, setSlug] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tenantSlug, setTenantSlug] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');

  const getAttribution = () => {
    try {
      const attr = localStorage.getItem('attribution');
      return attr ? JSON.parse(attr) : {};
    } catch {
      return {};
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) return;

    setLoading(true);
    setError('');

    try {
      const attr = getAttribution();
      const response = await fetch(`${API_BASE}/api/v1/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          email,
          phone,
          employeeCount,
          industry,
          consent,
          planCode,
          slug: slug || undefined,
          idempotencyKey: `${companyName}-${email}`.toLowerCase().replace(/[^a-z0-9]/g, '-'),
          captchaToken: captchaToken || 'dev-mode',
          utmSource: attr.utmSource,
          utmMedium: attr.utmMedium,
          utmCampaign: attr.utmCampaign,
          utmContent: attr.utmContent,
          utmTerm: attr.utmTerm,
          landingPage: attr.landingPage || '/',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mendaftar');
      }

      setTenantSlug(data.tenantSlug);
      setToken(data.token);
      setStep('verification');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftar. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const [verificationToken, setVerificationToken] = useState('');

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationToken.trim()) {
      setError('Token verifikasi wajib diisi');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/v1/auth/verify-email?token=${verificationToken}`, {
        method: 'GET',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Token tidak valid');
      }

      setStep('setup');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verifikasi gagal. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Password tidak cocok');
      return;
    }
    if (password.length < 8) {
      setError('Password minimal 8 karakter');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/v1/auth/set-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Setup gagal');
      }

      window.location.href = `https://${tenantSlug}.flexy-hrms.com/setup-onboarding`;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup gagal. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'form') {
    return (
      <main className="min-h-screen bg-white">
        <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
          <div className="container-max">
            <div className="max-w-2xl mx-auto">
              <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
                {t('auth.signup')}
              </h1>
              <p className="text-lg text-gray-600 mb-8 text-center">
                Coba Flexy HRMS 14 hari—fitur penuh, lalu baca-only setelah trial.
              </p>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('auth.companyName')}
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="Contoh: UD. Mitra Mandiri"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('auth.email')}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="contact@perusahaan.com"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Telepon
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="+62 812-3456-7890"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Slug Tenant (opsional)
                    </label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="contoh-perusahaan"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Huruf kecil, angka, dan hyphen. Min 3 karakter.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('auth.employeeCount')}
                      </label>
                      <select
                        value={employeeCount}
                        onChange={(e) => setEmployeeCount(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      >
                        <option value="50">50-100 karyawan</option>
                        <option value="200">100-500 karyawan</option>
                        <option value="500">500+ karyawan</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('auth.industry')}
                      </label>
                      <select
                        value={industry}
                        onChange={(e) => setIndustry(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      >
                        <option value="" disabled>-- Pilih industri --</option>
                        <option value="perkebunan">Perkebunan / Lahan</option>
                        <option value="jasa">Perusahaan Jasa</option>
                        <option value="startup">Startup Teknologi</option>
                        <option value="lainnya">Lainnya</option>
                      </select>
                    </div>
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
                  {/* CAPTCHA placeholder (Turnstile/hCaptcha) */}
                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-center">
                    <p className="text-xs text-gray-500">
                      [CAPTCHA] - Integrasikan Turnstile/hCaptcha di produksi
                    </p>
                    <input type="hidden" name="captchaToken" value="dev-mode" />
                  </div>
                  {/* Honeypot field for anti-bot */}
                  <div style={{ display: 'none' }} aria-hidden="true">
                    <input type="text" name="website" tabIndex={-1} autoComplete="off" />
                  </div>
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="w-5 h-5 mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      required
                    />
                    <span className="text-sm text-gray-600">
                      {t('auth.consent')}{' '}
                      <Link href="/privacy-policy" className="font-medium text-blue-600 hover:underline">
                        {t('auth.privacyPolicy')}
                      </Link>{' '}
                      dan{' '}
                      <Link href="/terms-of-service" className="font-medium text-blue-600 hover:underline">
                        {t('auth.termsOfService')}
                      </Link>
                    </span>
                  </div>
                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                      {error}
                    </div>
                  )}
                  <p className="text-xs text-gray-500">
                    Daftar = buat tenant + admin pertama + langganan trial 14 hari. Data tidak dihapus setelah trial.
                  </p>
                  <button
                    type="submit"
                    disabled={!consent || loading}
                    className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? t('common.loading') : 'Lanjut ke Verifikasi Email'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (step === 'verification') {
    return (
      <main className="min-h-screen bg-white">
        <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
          <div className="container-max">
            <div className="max-w-xl mx-auto">
              <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
                Email Terkirim
              </h1>
              <p className="text-lg text-gray-600 mb-8 text-center">
                Kirimkan verifikasi ke{' '}
                <span className="font-medium text-blue-600">{email}</span>
              </p>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
                <p className="text-gray-600 mb-6">
                  Token satu pakai, kedaluwarsa 24 jam. Cek inbox (dan spam).
                </p>
                <form onSubmit={handleVerifySubmit} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Token Verifikasi
                    </label>
                    <input
                      type="text"
                      required
                      value={verificationToken}
                      onChange={(e) => setVerificationToken(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="Token verifikasi"
                    />
                  </div>
                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                      {error}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50"
                  >
                    {loading ? t('common.loading') : 'Verifikasi & Lanjutkan'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (step === 'setup') {
    return (
      <main className="min-h-screen bg-white">
        <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
          <div className="container-max">
            <div className="max-w-xl mx-auto">
              <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
                Set Password
              </h1>
              <p className="text-lg text-gray-600 mb-8 text-center">
                Buat password untuk akun administrator tenant Anda. Jangan kirim password melalui email/URL untuk alasan keamanan.
              </p>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
                <form onSubmit={handleSetupSubmit} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('auth.password')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="Minimal 8 karakter"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('auth.confirmPassword')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="Ulangi password"
                    />
                  </div>
                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
                      {error}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50"
                  >
                    {loading ? t('common.loading') : 'Selesaikan Setup'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }
}