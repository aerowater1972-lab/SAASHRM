import { useState } from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Kalkulator PPh 21 (TER) - Flexy HRM',
  description: 'Hitung PPh 21 TER dengan kalkulator gratis. Input gaji, tunjangan, status kawin, jumlah anak.',
};

// Simplified PPh 21 TER calculation
function calculatePPH21(gajiBulanan: number, tunjangan: number, statusKawin: boolean, jumlahAnak: number) {
  const totalPenghasilan = gajiBulanan + tunjangan;
  const ptkp = statusKawin ? 54000000 : 0; // PTKP kawin
  const ptkpAnak = jumlahAnak * 4500000; // PTKP per anak
  const totalPTKP = ptkp + ptkpAnak;
  
  // Simplified progressive tax (simplified for demonstration)
  const pkp = Math.max(0, totalPenghasilan * 12 - totalPTKP);
  
  let pajakTahunan = 0;
  if (pkp <= 60000000) {
    pajakTahunan = pkp * 0.05;
  } else if (pkp <= 250000000) {
    pajakTahunan = 3000000 + (pkp - 60000000) * 0.15;
  } else if (pkp <= 500000000) {
    pajakTahunan = 31500000 + (pkp - 250000000) * 0.25;
  } else {
    pajakTahunan = 94000000 + (pkp - 500000000) * 0.30;
  }
  
  const pajakBulanan = pajakTahunan / 12;
  
  return {
    bulanan: Math.round(pajakBulanan),
    tahunan: Math.round(pajakTahunan),
    disclaimer: 'Regulasi berlaku Oktober 2025. Hasil ini adalah estimasi, bukan perhitungan resmi.',
  };
}

export default function KalkulatorPPH21() {
  const [gaji, setGaji] = useState('');
  const [tunjangan, setTunjangan] = useState('');
  const [statusKawin, setStatusKawin] = useState(false);
  const [jumlahAnak, setJumlahAnak] = useState('0');
  const [result, setResult] = useState<any>(null);

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    const gajiNum = parseFloat(gaji) || 0;
    const tunjanganNum = parseFloat(tunjangan) || 0;
    const anakNum = parseInt(jumlahAnak) || 0;
    
    const calc = calculatePPH21(gajiNum, tunjanganNum, statusKawin, anakNum);
    setResult(calc);
  };

  return (
    <main className="min-h-screen bg-white">
      <section className="py-16 lg:py-24 bg-gradient-to-b from-blue-50 to-white">
        <div className="container-max">
          <div className="max-w-2xl mx-auto">
            <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 text-center">
              Kalkulator PPh 21 (TER)
            </h1>
            <p className="text-lg text-gray-600 mb-8 text-center">
              Hitung PPh 21 dengan mudah. Input gaji bulanan, tunjangan, status kawin, dan jumlah anak.
            </p>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
              <form onSubmit={handleCalculate} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Gaji Bulanan (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    value={gaji}
                    onChange={(e) => setGaji(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                    placeholder="5000000"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Tunjangan (Rp)
                  </label>
                  <input
                    type="number"
                    value={tunjangan}
                    onChange={(e) => setTunjangan(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Status Kawin
                  </label>
                  <select
                    value={statusKawin ? 'kawin' : 'belum'}
                    onChange={(e) => setStatusKawin(e.target.value === 'kawin')}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  >
                    <option value="belum">Belum Kawin</option>
                    <option value="kawin">Kawin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Jumlah Anak
                  </label>
                  <select
                    value={jumlahAnak}
                    onChange={(e) => setJumlahAnak(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  >
                    <option value="0">0 anak</option>
                    <option value="1">1 anak</option>
                    <option value="2">2 anak</option>
                    <option value="3">3 anak</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-4 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/25"
                >
                  Hitung PPh 21
                </button>
              </form>

              {result && (
                <div className="mt-8 p-6 bg-blue-50 rounded-2xl border border-blue-200">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Hasil Perhitungan</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600">PPh 21 Bulanan:</span>
                      <span className="font-bold text-gray-900">Rp {result.bulanan.toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">PPh 21 Tahunan:</span>
                      <span className="font-bold text-gray-900">Rp {result.tahunan.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-4">{result.disclaimer}</p>
                  <div className="mt-6 pt-6 border-t border-blue-200">
                    <p className="text-sm text-gray-600 mb-4">
                      Otomatiskan perhitungan PPh 21 dengan Flexy HRMS:
                    </p>
                    <Link
                      href="/signup"
                      className="inline-flex items-center justify-center w-full py-3 px-6 bg-blue-600 text-white font-semibold rounded-full hover:bg-blue-700 transition-colors"
                    >
                      Coba Flexy HRMS 14 Hari
                    </Link>
                  </div>
                </div>
              )}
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