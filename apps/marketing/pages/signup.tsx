import Link from 'next/link';
import { useState } from 'react';

export const metadata = {
  title: 'Daftar - Flexy HRM',
  description: 'Daftar trial gratis 14 hari di Flexy HRMS. Buat tenant, undang user, atur shift.',
};

export default function SignupPage() {
  const [step, setStep] = useState<'form' | 'verification' | 'setup'>('form');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [employeeCount, setEmployeeCount] = useState('50');
  const [industry, setIndustry] = useState('');
  const [consent, setConsent] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent) return;
    setStep('verification');
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep('setup');
  };

  if (step === 'form') {
    return (
      <main className="min-h-screen bg-white">
        <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
          <div className="container-max">
            <div className="max-w-2xl mx-auto">
              <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
                Daftar Trial Gratis
              </h1>
              <p className="text-lg text-gray-600 mb-8 text-center">
                Coba Flexy HRMS 14 hari—fitur penuh, lalu baca-only setelah trial.
              </p>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Nama Perusahaan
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
                      Email Kerja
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Jumlah Karyawan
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
                        Industri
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
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="w-5 h-5 mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      required
                    />
                    <span className="text-sm text-gray-600">
                      Saya menyetujui{' '}
                      <Link href="/privacy-policy" className="font-medium text-blue-600 hover:underline">
                        Kebijakan Privasi
                      </Link>{' '}
                      dan{' '}
                      <Link href="/terms-of-service" className="font-medium text-blue-600 hover:underline">
                        Syarat & Ketentuan
                      </Link>
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Daftar = buat tenant + admin pertama + langganan trial 14 hari. Data tidak dihapus setelah trial.
                  </p>
                  <button
                    type="submit"
                    disabled={!consent}
                    className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Lanjut ke Verifikasi Email
                  </button>
                </form>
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
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                      placeholder="Token verifikasi"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25"
                  >
                    Verifikasi & Lanjutkan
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
                <form className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Password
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
                      Ulangi Password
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
                  <button
                    type="submit"
                    className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25"
                  >
                    Selesaikan Setup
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