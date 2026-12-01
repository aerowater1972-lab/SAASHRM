import Link from 'next/link';
import { useTranslation } from '../lib/i18n';

export const metadata = {
  title: 'Halaman Tidak Ditemukan - Flexy HRM',
  description: 'Halaman yang Anda cari tidak ditemukan.',
};

export default function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <main className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center px-4">
        <h1 className="text-6xl font-bold text-gray-900 mb-4">{t('notFound.title')}</h1>
        <h2 className="text-2xl font-bold text-gray-700 mb-4">{t('notFound.subtitle')}</h2>
        <p className="text-gray-600 mb-8 max-w-md mx-auto">
          {t('notFound.desc')}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center px-8 py-4 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors"
          >
            {t('notFound.backHome')}
          </Link>
          <Link
            href="/hubungi-sales"
            className="inline-flex items-center justify-center px-8 py-4 border-2 border-blue-600 text-blue-600 font-semibold rounded-full hover:bg-blue-50 transition-colors"
          >
            {t('notFound.contactSales')}
          </Link>
        </div>
      </div>
    </main>
  );
}