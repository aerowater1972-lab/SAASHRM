import Link from 'next/link';

export default function Footer() {
  return (
    <footer style={{ backgroundColor: '#111827', color: '#D1D5DB' }}>
      <div className="container-max py-12 lg:py-16">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '2rem' }}>
          {/* Company */}
          <div>
            <div className="flex items-center mb-4">
              <span style={{ color: '#FFFFFF', fontSize: '1.5rem', fontWeight: 'bold' }}>Flexy</span>
              <span style={{ color: '#60A5FA', fontSize: '1.5rem', fontWeight: 'bold' }}>HRM</span>
            </div>
            <p style={{ color: '#D1D5DB', fontSize: '0.875rem', marginBottom: '1.5rem', lineHeight: '1.625', maxWidth: '20rem' }}>
              HRM multi-tenant untuk UKM-Menengah Indonesia.
              <br />
              Anti fake-GPS, e-Bupot PPh 21, UMK/UMP.
            </p>
            <div className="flex space-x-3">
              <a href="#" className="w-9 h-9 rounded-full flex items-center justify-center transition-colors" style={{ backgroundColor: '#374151', color: '#D1D5DB' }}>
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z" />
                </svg>
              </a>
              <a href="#" className="w-9 h-9 rounded-full flex items-center justify-center transition-colors" style={{ backgroundColor: '#374151', color: '#D1D5DB' }}>
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M22.46 6c-.77.35-1.6.58-2.46.69.88-.53 1.56-1.37 1.88-2.38-.83.5-1.75.85-2.72 1.05C18.37 4.5 17.26 4 16 4c-2.35 0-4.27 1.92-4.27 4.29 0 .34.04.67.11.98C8.28 9.09 5.11 7.38 3 4.79c-.37.63-.58 1.37-.58 2.15 0 1.49.75 2.81 1.91 3.56-.71 0-1.37-.2-1.95-.5v.03c0 2.08 1.48 3.82 3.44 4.21a4.22 4.22 0 0 1-1.93.07 4.28 4.28 0 0 0 4 2.98 8.521 8.521 0 0 1-5.33 1.84c-.34 0-.68-.02-1.02-.06C3.44 20.29 5.7 21 8.12 21 16 21 20.33 14.46 20.33 8.79c0-.19 0-.37-.01-.56.84-.6 1.56-1.36 2.14-2.23z" />
                </svg>
              </a>
              <a href="#" className="w-9 h-9 rounded-full flex items-center justify-center transition-colors" style={{ backgroundColor: '#374151', color: '#D1D5DB' }}>
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Layanan */}
          <div>
            <h3 style={{ color: '#FFFFFF', fontWeight: 'bold', marginBottom: '1rem', fontSize: '1rem' }}>Layanan</h3>
            <ul className="space-y-2.5 text-sm" style={{ color: '#D1D5DB' }}>
              <li><Link href="/fitur/absensi" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Absensi & Kehadiran</Link></li>
              <li><Link href="/fitur/payroll" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Payroll & Pajak</Link></li>
              <li><Link href="/fitur/hr" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">HR Administration</Link></li>
              <li><Link href="/fitur/k3" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">K3 & Employee Relations</Link></li>
              <li><Link href="/fitur/rekrutmen" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Rekrutmen</Link></li>
              <li><Link href="/fitur/performance" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Performance & Talent</Link></li>
              <li><Link href="/fitur/ess" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">ESS & Mobile</Link></li>
            </ul>
          </div>

          {/* Solusi Bisnis */}
          <div>
            <h3 style={{ color: '#FFFFFF', fontWeight: 'bold', marginBottom: '1rem', fontSize: '1rem' }}>Solusi Bisnis</h3>
            <ul className="space-y-2.5 text-sm" style={{ color: '#D1D5DB' }}>
              <li><Link href="/solusi/perkebunan" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Perkebunan / Lahan</Link></li>
              <li><Link href="/solusi/jasa" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Perusahaan Jasa</Link></li>
              <li><Link href="/solusi/startup" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Startup Teknologi</Link></li>
              <li><Link href="/solusi/retail" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Retail</Link></li>
            </ul>
          </div>

          {/* Tambahan */}
          <div>
            <h3 style={{ color: '#FFFFFF', fontWeight: 'bold', marginBottom: '1rem', fontSize: '1rem' }}>Tambahan</h3>
            <ul className="space-y-2.5 text-sm" style={{ color: '#D1D5DB' }}>
              <li><Link href="/tentang-kami" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Informasi Perusahaan</Link></li>
              <li><Link href="/faq" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">FAQ</Link></li>
              <li><Link href="/karir" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Karir</Link></li>
              <li><Link href="/keamanan" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Keamanan</Link></li>
              <li><Link href="/blog" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Blog</Link></li>
              <li><Link href="/harga" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Harga</Link></li>
              <li><Link href="/hubungi-sales" style={{ color: '#D1D5DB' }} className="hover:text-white transition-colors">Hubungi Kami</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div style={{ borderTop: '1px solid #374151', marginTop: '3rem' }}>
          <div className="container-max py-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <p style={{ color: '#D1D5DB', fontSize: '0.875rem' }}>
              © {new Date().getFullYear()} Flexy HRM. All Rights Reserved.
            </p>
            <div className="flex flex-wrap gap-6 justify-center md:justify-end">
              <Link href="/privacy-policy" style={{ color: '#D1D5DB', fontSize: '0.875rem' }} className="hover:text-white transition-colors">
                Pemberitahuan Privasi
              </Link>
              <Link href="/terms-of-service" style={{ color: '#D1D5DB', fontSize: '0.875rem' }} className="hover:text-white transition-colors">
                Syarat dan Ketentuan
              </Link>
              <Link href="/cookie-policy" style={{ color: '#D1D5DB', fontSize: '0.875rem' }} className="hover:text-white transition-colors">
                Pengaturan Cookie
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}