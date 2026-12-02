#!/usr/bin/env node
/**
 * DEMO SEED — 3 tenant demo dengan paket berbeda
 * ---------------------------------------------------------------------------
 * Membuat data demo lengkap untuk:
 *   - demo-standar     : PT Sinar Retail Nusantara (STANDARD, 20 karyawan)
 *   - demo-profesional : PT Karya Digital Teknologi (PROFESSIONAL, 24 karyawan)
 *   - demo-enterprise  : PT Nusantara Manufaktur Global (ENTERPRISE, 30 karyawan)
 *
 * AMAN UNTUK DIULANG:
 *   Skrip menghapus HANYA data milik 3 tenant demo di atas (FK-safe), lalu
 *   membuat ulang semuanya. Tenant lain (mis. `default`) tidak disentuh.
 *
 * KEAMANAN:
 *   - Menolak berjalan di NODE_ENV=production.
 *   - Menolak database non-local kecuali DEMO_SEED_ALLOW_REMOTE=true.
 *   - Password akun demo adalah dummy dan sengaja dicetak ke konsol.
 *
 * ASUMSI / [KEPUTUSAN BISNIS]:
 *   Harga paket, nominal gaji, tarif pajak/BPJS, dan nomor invoice adalah data
 *   dummy untuk demo. Nilai komersial final harus ditetapkan oleh bisnis.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const ROOT = path.join(__dirname, '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const value = match[2].trim().replace(/^["']|["']$/g, '');
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

loadEnvFile(path.join(ROOT, 'apps', 'api', '.env'));
if (!process.env.DATABASE_URL) loadEnvFile(path.join(ROOT, '.env'));

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL tidak ditemukan. Isi apps/api/.env terlebih dahulu.');
}

const dbUrl = new URL(process.env.DATABASE_URL);
const localHosts = new Set(['localhost', '127.0.0.1', '::1', 'host.docker.internal']);
if (process.env.NODE_ENV === 'production') {
  throw new Error('Seed demo DITOLAK: NODE_ENV=production.');
}
if (!localHosts.has(dbUrl.hostname) && process.env.DEMO_SEED_ALLOW_REMOTE !== 'true') {
  throw new Error(
    `Seed demo DITOLAK: database ${dbUrl.hostname} bukan localhost. ` +
      'Gunakan DEMO_SEED_ALLOW_REMOTE=true hanya untuk staging berisi data dummy.',
  );
}

const prisma = new PrismaClient();
const PASSWORD = process.env.DEMO_SEED_PASSWORD || 'Demo123!';
const DEMO_TENANT_IDS = ['demo-standar', 'demo-profesional', 'demo-enterprise'];
const YEAR = new Date().getUTCFullYear();
const MONTH = new Date().getUTCMonth();
const TODAY = new Date(Date.UTC(YEAR, MONTH, new Date().getUTCDate()));
const PREV_MONTH_DATE = new Date(Date.UTC(YEAR, MONTH - 1, 1));
const PREV_YEAR = PREV_MONTH_DATE.getUTCFullYear();
const PREV_MONTH = PREV_MONTH_DATE.getUTCMonth();
const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function resolveEncryptionKey() {
  const raw = process.env.DATA_ENCRYPTION_KEY;
  if (!raw || raw.length < 32) return Buffer.from('dev-only-insecure-key-change-me!!'.padEnd(32, '0')).subarray(0, 32);
  const buf = Buffer.from(raw);
  return buf.length >= 32 ? buf.subarray(0, 32) : Buffer.from(raw.padEnd(32, '0')).subarray(0, 32);
}
const ENCRYPTION_KEY = resolveEncryptionKey();
function encryptValue(plain) {
  if (plain === undefined || plain === null) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

function round(value) {
  return Math.round(Number(value || 0));
}
function addDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}
function dateAt(date, hhmm, dayOffset = 0) {
  const [hour, minute] = hhmm.split(':').map(Number);
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + dayOffset);
  next.setUTCHours(hour, minute, 0, 0);
  return next;
}
function dateKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}
function periodKey(year, month) {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}
function periodLabel(year, month) {
  return `${MONTHS_ID[month]} ${year}`;
}
function pad(value, size = 3) {
  return String(value).padStart(size, '0');
}
function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
}
function isBlank(value) {
  return value === undefined || value === null || value === '';
}

const NAME_POOL = [
  ['Aditya Pratama', 'MALE'], ['Nadia Putri', 'FEMALE'], ['Rizky Maulana', 'MALE'],
  ['Siti Aminah', 'FEMALE'], ['Budi Hartono', 'MALE'], ['Dewi Anggraini', 'FEMALE'],
  ['Agus Setiawan', 'MALE'], ['Maya Sari', 'FEMALE'], ['Fajar Nugroho', 'MALE'],
  ['Rina Wulandari', 'FEMALE'], ['Dimas Saputra', 'MALE'], ['Intan Permata', 'FEMALE'],
  ['Hendra Gunawan', 'MALE'], ['Fitri Handayani', 'FEMALE'], ['Andi Wijaya', 'MALE'],
  ['Larasati Kusuma', 'FEMALE'], ['Bayu Susanto', 'MALE'], ['Melati Indah', 'FEMALE'],
  ['Rudi Firmansyah', 'MALE'], ['Ayu Lestari', 'FEMALE'], ['Reza Ramadhan', 'MALE'],
  ['Citra Dewi', 'FEMALE'], ['Yoga Pratama', 'MALE'], ['Nabila Rahma', 'FEMALE'],
  ['Eko Prasetyo', 'MALE'], ['Sri Wahyuni', 'FEMALE'], ['Dedi Kurniawan', 'MALE'],
  ['Wulan Sari', 'FEMALE'], ['Arif Hidayat', 'MALE'], ['Mega Puspita', 'FEMALE'],
  ['Sigit Pratama', 'MALE'], ['Desi Ratnasari', 'FEMALE'], ['Indra Permana', 'MALE'],
  ['Anisa Fitriani', 'FEMALE'], ['Bambang Sutrisno', 'MALE'],
];

const GRADES = [
  { code: 'DIR', name: 'Director', level: 7, minSalary: 40000000, maxSalary: 65000000, riskLevel: 'LOW' },
  { code: 'GM', name: 'General Manager', level: 6, minSalary: 30000000, maxSalary: 50000000, riskLevel: 'LOW' },
  { code: 'MGR', name: 'Manager', level: 5, minSalary: 15000000, maxSalary: 35000000, riskLevel: 'LOW' },
  { code: 'SPV', name: 'Supervisor', level: 4, minSalary: 8000000, maxSalary: 15000000, riskLevel: 'MEDIUM' },
  { code: 'SENIOR', name: 'Senior Staff', level: 3, minSalary: 10000000, maxSalary: 26000000, riskLevel: 'MEDIUM' },
  { code: 'STAFF', name: 'Staff', level: 2, minSalary: 4500000, maxSalary: 12000000, riskLevel: 'MEDIUM' },
  { code: 'JUNIOR', name: 'Junior Staff', level: 1, minSalary: 3500000, maxSalary: 6500000, riskLevel: 'MEDIUM' },
];

const dep = (code, name) => ({ code, name });
const pos = (code, name, departmentCode, gradeCode, baseSalary, isHead = false, riskLevel = 'MEDIUM') => ({
  code, name, departmentCode, gradeCode, baseSalary, isHead, riskLevel,
});

const TENANT_SPECS = [
  {
    id: 'demo-standar',
    name: 'PT Sinar Retail Nusantara',
    domain: 'sinarretail.example',
    package: 'STANDARD',
    planCode: 'STANDARD',
    billingCycle: 'MONTHLY',
    prefix: 'SRN',
    industry: 'Retail',
    city: 'Jakarta',
    province: 'DKI Jakarta',
    address: 'Jl. Demo Retail No. 21, Jakarta Selatan (data dummy)',
    brand: ['#0F766E', '#14B8A6'],
    employeeCount: 20,
    nameOffset: 0,
    workDays: [1, 2, 3, 4, 5, 6],
    entities: [
      { code: 'HQ', name: 'Kantor Pusat Jakarta', city: 'Jakarta Selatan', province: 'DKI Jakarta', address: 'Jl. Demo Retail No. 21 (dummy)' },
      { code: 'BR', name: 'Distribution Center Bekasi', city: 'Bekasi', province: 'Jawa Barat', address: 'Jl. Demo Logistik No. 8 (dummy)' },
    ],
    departments: [
      dep('EXEC', 'Executive Office'), dep('HR', 'Human Resources'), dep('FIN', 'Finance & Accounting'),
      dep('OPS', 'Retail Operations'), dep('MERCH', 'Merchandising'), dep('LOG', 'Warehouse & Logistics'),
      dep('CS', 'Customer Service'), dep('MKT', 'Marketing'), dep('IT', 'IT & Digital'),
    ],
    positions: [
      pos('DIRUT', 'Direktur Utama', 'EXEC', 'DIR', 45000000, true, 'LOW'),
      pos('HRM', 'HR Manager', 'HR', 'MGR', 18000000, true),
      pos('FINM', 'Finance Manager', 'FIN', 'MGR', 20000000, true),
      pos('OPSM', 'Retail Operations Manager', 'OPS', 'MGR', 22000000, true),
      pos('SALES', 'Sales Associate', 'OPS', 'STAFF', 5500000),
      pos('STSPV', 'Store Supervisor', 'OPS', 'SPV', 9000000, true),
      pos('CASH', 'Cashier', 'OPS', 'STAFF', 5000000),
      pos('MERM', 'Merchandising Manager', 'MERCH', 'MGR', 18000000, true),
      pos('MER', 'Merchandiser', 'MERCH', 'SENIOR', 7500000),
      pos('WHS', 'Warehouse Supervisor', 'LOG', 'SPV', 9500000, true),
      pos('WHST', 'Warehouse Staff', 'LOG', 'STAFF', 5500000),
      pos('CSS', 'Customer Service Supervisor', 'CS', 'SPV', 8500000, true),
      pos('CSO', 'Customer Service Officer', 'CS', 'STAFF', 5500000),
      pos('MKTM', 'Marketing Manager', 'MKT', 'MGR', 17000000, true),
      pos('MKTST', 'Marketing Staff', 'MKT', 'STAFF', 6500000),
      pos('ITM', 'IT Manager', 'IT', 'MGR', 19000000, true),
      pos('ITST', 'IT Support', 'IT', 'STAFF', 7000000),
      pos('FINST', 'Finance Staff', 'FIN', 'STAFF', 7500000),
      pos('ACCST', 'Accounting Staff', 'FIN', 'STAFF', 7200000),
      pos('HRST', 'HR Staff', 'HR', 'STAFF', 7000000),
    ],
    shifts: [
      { code: 'PAGI', name: 'Shift Pagi', startTime: '08:00', endTime: '17:00', breakStart: '12:00', breakEnd: '13:00', color: '#0EA5E9' },
      { code: 'SIANG', name: 'Shift Siang', startTime: '13:00', endTime: '22:00', breakStart: '17:00', breakEnd: '18:00', color: '#F59E0B' },
    ],
    leaveRequests: [
      [4, 'CUTI', -16, 3, 'APPROVED', 'Liburan keluarga'], [7, 'SAKIT', -10, 2, 'APPROVED', 'Demam dan istirahat dokter'],
      [9, 'IZIN', -3, 1, 'PENDING', 'Keperluan keluarga'], [12, 'CUTI', 5, 2, 'PENDING', 'Acara keluarga'],
      [15, 'SAKIT', -21, 2, 'APPROVED', 'Sakit dan surat dokter'], [18, 'CUTI', -28, 5, 'REJECTED', 'Cuti panjang'],
      [6, 'CUTI', -7, 1, 'APPROVED', 'Urusan pribadi'], [11, 'IZIN', -1, 1, 'APPROVED', 'Mengurus dokumen'],
    ],
    loans: [
      [7, 12000000, 6, 'Renovasi rumah'], [12, 6000000, 6, 'Pendidikan anak'], [18, 20000000, 10, 'Kendaraan operasional'],
    ],
    expenses: [
      [4, 'TRAVEL', 'Perjalanan dinas ke cabang Bandung', 1850000, 'APPROVED', 'MANUAL'],
      [6, 'MEAL', 'Konsumsi rapat regional', 650000, 'COMPLETED', 'PAYROLL'],
      [9, 'TRANSPORTATION', 'Transport survei lokasi toko', 420000, 'PENDING', 'PAYROLL'],
      [12, 'OFFICE_SUPPLIES', 'Peralatan display toko', 1250000, 'COMPLETED', 'MANUAL'],
      [15, 'TRAINING', 'Materi pelatihan merchandising', 900000, 'APPROVED', 'PAYROLL'],
      [18, 'UTILITIES', 'Listrik gudang tambahan', 2100000, 'REJECTED', 'MANUAL'],
    ],
  },
  {
    id: 'demo-profesional',
    name: 'PT Karya Digital Teknologi',
    domain: 'karyadigital.example',
    package: 'PROFESSIONAL',
    planCode: 'PROFESSIONAL',
    billingCycle: 'ANNUAL',
    prefix: 'KDT',
    industry: 'Teknologi',
    city: 'Jakarta',
    province: 'DKI Jakarta',
    address: 'Jl. Demo Digital No. 7, Jakarta Pusat (data dummy)',
    brand: ['#2563EB', '#7C3AED'],
    employeeCount: 24,
    nameOffset: 6,
    workDays: [1, 2, 3, 4, 5],
    entities: [
      { code: 'HQ', name: 'Kantor Pusat Jakarta', city: 'Jakarta Pusat', province: 'DKI Jakarta', address: 'Jl. Demo Digital No. 7 (dummy)' },
      { code: 'BR', name: 'Engineering Hub Bandung', city: 'Bandung', province: 'Jawa Barat', address: 'Jl. Demo Kreatif No. 14 (dummy)' },
    ],
    departments: [
      dep('EXEC', 'Executive Office'), dep('HR', 'People & Culture'), dep('FIN', 'Finance'),
      dep('ENG', 'Engineering'), dep('PROD', 'Product'), dep('DESIGN', 'Product Design'),
      dep('DATA', 'Data & Analytics'), dep('SALES', 'Sales'), dep('MKT', 'Marketing'),
      dep('CS', 'Customer Success'), dep('IT', 'IT Operations'), dep('GA', 'General Affairs'),
      dep('LEGAL', 'Legal & Compliance'),
    ],
    positions: [
      pos('CEO', 'Chief Executive Officer', 'EXEC', 'DIR', 50000000, true, 'LOW'),
      pos('PCM', 'People & Culture Manager', 'HR', 'MGR', 22000000, true),
      pos('FINM', 'Finance Manager', 'FIN', 'MGR', 24000000, true),
      pos('ENGM', 'Engineering Manager', 'ENG', 'MGR', 32000000, true),
      pos('SWE', 'Software Engineer', 'ENG', 'SENIOR', 18000000),
      pos('SRSE', 'Senior Software Engineer', 'ENG', 'SENIOR', 26000000),
      pos('QA', 'QA Engineer', 'ENG', 'STAFF', 13000000),
      pos('DEVOPS', 'DevOps Engineer', 'ENG', 'SENIOR', 20000000),
      pos('PM', 'Product Manager', 'PROD', 'MGR', 28000000, true),
      pos('PD', 'Product Designer', 'DESIGN', 'SENIOR', 17000000),
      pos('DA', 'Data Analyst', 'DATA', 'STAFF', 14000000),
      pos('DS', 'Data Scientist', 'DATA', 'SENIOR', 22000000),
      pos('SALESM', 'Sales Manager', 'SALES', 'MGR', 25000000, true),
      pos('AE', 'Account Executive', 'SALES', 'STAFF', 12000000),
      pos('MKTM', 'Marketing Manager', 'MKT', 'MGR', 23000000, true),
      pos('CONTENT', 'Content Strategist', 'MKT', 'STAFF', 11000000),
      pos('CSM', 'Customer Success Manager', 'CS', 'MGR', 21000000, true),
      pos('CSA', 'Customer Success Associate', 'CS', 'STAFF', 10000000),
      pos('FINST', 'Finance Staff', 'FIN', 'STAFF', 9000000),
      pos('HRST', 'People & Culture Staff', 'HR', 'STAFF', 9000000),
      pos('REC', 'Recruiter', 'HR', 'STAFF', 10000000),
      pos('ITST', 'IT Support', 'IT', 'STAFF', 9000000),
      pos('OM', 'Office Manager', 'GA', 'SPV', 10000000),
      pos('LEGAL', 'Legal & Compliance Officer', 'LEGAL', 'SENIOR', 16000000),
    ],
    shifts: [
      { code: 'FLEXI', name: 'Flexible Day', startTime: '09:00', endTime: '18:00', breakStart: '12:00', breakEnd: '13:00', color: '#2563EB' },
      { code: 'PAGI', name: 'Shift Pagi', startTime: '08:00', endTime: '17:00', breakStart: '12:00', breakEnd: '13:00', color: '#0EA5E9' },
    ],
    leaveRequests: [
      [5, 'CUTI', -14, 2, 'APPROVED', 'Liburan keluarga'], [8, 'SAKIT', -9, 1, 'APPROVED', 'Kontrol kesehatan'],
      [10, 'IZIN', -2, 1, 'PENDING', 'Keperluan administrasi'], [13, 'CUTI', 6, 3, 'PENDING', 'Pulang kampung'],
      [16, 'SAKIT', -23, 2, 'APPROVED', 'Sakit dan surat dokter'], [19, 'CUTI', -27, 4, 'REJECTED', 'Cuti bersamaan rilis'],
      [7, 'CUTI', -6, 1, 'APPROVED', 'Urusan pribadi'], [12, 'IZIN', 1, 1, 'APPROVED', 'Menghadiri acara sekolah'],
    ],
    loans: [
      [6, 15000000, 6, 'Renovasi rumah'], [11, 8000000, 6, 'Pendidikan anak'], [17, 24000000, 12, 'Kendaraan operasional'],
    ],
    expenses: [
      [5, 'TRAVEL', 'Perjalanan dinas ke Bandung', 2250000, 'APPROVED', 'MANUAL'],
      [7, 'MEAL', 'Konsumsi sesi product review', 550000, 'COMPLETED', 'PAYROLL'],
      [9, 'TRANSPORTATION', 'Transport ke lokasi klien', 380000, 'PENDING', 'PAYROLL'],
      [12, 'OFFICE_SUPPLIES', 'Peralatan kerja remote', 1450000, 'COMPLETED', 'MANUAL'],
      [15, 'TRAINING', 'Workshop cloud architecture', 1750000, 'APPROVED', 'PAYROLL'],
      [18, 'ENTERTAINMENT', 'Jamuan klien enterprise', 2650000, 'REJECTED', 'MANUAL'],
    ],
  },
  {
    id: 'demo-enterprise',
    name: 'PT Nusantara Manufaktur Global',
    domain: 'nusantaramfg.example',
    package: 'ENTERPRISE',
    planCode: 'ENTERPRISE',
    billingCycle: 'ANNUAL',
    prefix: 'NMG',
    industry: 'Manufaktur',
    city: 'Bekasi',
    province: 'Jawa Barat',
    address: 'Kawasan Industri Demo Blok C-12, Cikarang (data dummy)',
    brand: ['#B45309', '#0F766E'],
    employeeCount: 30,
    nameOffset: 12,
    workDays: [1, 2, 3, 4, 5, 6],
    entities: [
      { code: 'HQ', name: 'Pabrik & Kantor Pusat Cikarang', city: 'Cikarang', province: 'Jawa Barat', address: 'Kawasan Industri Demo Blok C-12 (dummy)' },
      { code: 'BR', name: 'Gudang Distribusi Surabaya', city: 'Surabaya', province: 'Jawa Timur', address: 'Jl. Demo Distribusi No. 9 (dummy)' },
    ],
    departments: [
      dep('EXEC', 'Executive Office'), dep('HR', 'Human Resources'), dep('FIN', 'Finance & Accounting'),
      dep('PROD', 'Production'), dep('QC', 'Quality Control'), dep('MAINT', 'Maintenance'),
      dep('SCM', 'Supply Chain'), dep('WH', 'Warehouse'), dep('ENG', 'Industrial Engineering'),
      dep('HSE', 'Health, Safety & Environment'), dep('SALES', 'Sales'), dep('PROC', 'Procurement'),
      dep('IT', 'IT'), dep('GA', 'General Affairs'),
    ],
    positions: [
      pos('PLANTM', 'Plant Manager', 'EXEC', 'GM', 45000000, true, 'LOW'),
      pos('HRM', 'HR Manager', 'HR', 'MGR', 22000000, true),
      pos('FINM', 'Finance Manager', 'FIN', 'MGR', 24000000, true),
      pos('PRODM', 'Production Manager', 'PROD', 'MGR', 28000000, true, 'HIGH'),
      pos('PRODOP', 'Production Operator', 'PROD', 'STAFF', 6500000, false, 'HIGH'),
      pos('PRODSPV', 'Production Supervisor', 'PROD', 'SPV', 12000000, true, 'HIGH'),
      pos('QCM', 'QC Manager', 'QC', 'MGR', 24000000, true, 'HIGH'),
      pos('QCINS', 'QC Inspector', 'QC', 'STAFF', 8000000, false, 'HIGH'),
      pos('MAINTM', 'Maintenance Manager', 'MAINT', 'MGR', 23000000, true, 'HIGH'),
      pos('MAINTTECH', 'Maintenance Technician', 'MAINT', 'STAFF', 8500000, false, 'HIGH'),
      pos('SCMM', 'Supply Chain Manager', 'SCM', 'MGR', 25000000, true),
      pos('WHSPV', 'Warehouse Supervisor', 'WH', 'SPV', 11000000, true, 'HIGH'),
      pos('WHST', 'Warehouse Staff', 'WH', 'STAFF', 6500000, false, 'HIGH'),
      pos('IE', 'Industrial Engineer', 'ENG', 'SENIOR', 16000000),
      pos('HSEM', 'HSE Manager', 'HSE', 'MGR', 22000000, true, 'VERY_HIGH'),
      pos('HSEOFF', 'HSE Officer', 'HSE', 'STAFF', 9000000, false, 'VERY_HIGH'),
      pos('FINST', 'Finance Staff', 'FIN', 'STAFF', 8500000),
      pos('ACCST', 'Accounting Staff', 'FIN', 'STAFF', 8000000),
      pos('HRST', 'HR Staff', 'HR', 'STAFF', 8000000),
      pos('REC', 'Recruitment Officer', 'HR', 'STAFF', 9000000),
      pos('SALESM', 'Sales Manager', 'SALES', 'MGR', 26000000, true),
      pos('SALESEX', 'Sales Executive', 'SALES', 'STAFF', 11000000),
      pos('PROCM', 'Procurement Manager', 'PROC', 'MGR', 23000000, true),
      pos('PROCST', 'Procurement Staff', 'PROC', 'STAFF', 8500000),
      pos('ITST', 'IT Support', 'IT', 'STAFF', 9000000),
      pos('PRODOP2', 'Production Operator', 'PROD', 'STAFF', 6800000, false, 'HIGH'),
      pos('PRODOP3', 'Production Operator', 'PROD', 'STAFF', 6500000, false, 'HIGH'),
      pos('QCINS2', 'QC Inspector', 'QC', 'STAFF', 8000000, false, 'HIGH'),
      pos('WHST2', 'Warehouse Staff', 'WH', 'STAFF', 6500000, false, 'HIGH'),
      pos('GAST', 'Admin & GA Staff', 'GA', 'STAFF', 7000000),
    ],
    shifts: [
      { code: 'PAGI', name: 'Shift Pagi', startTime: '07:00', endTime: '15:00', breakStart: '11:00', breakEnd: '12:00', color: '#0EA5E9' },
      { code: 'SIANG', name: 'Shift Siang', startTime: '15:00', endTime: '23:00', breakStart: '18:00', breakEnd: '19:00', color: '#F59E0B' },
      { code: 'MALAM', name: 'Shift Malam', startTime: '23:00', endTime: '07:00', breakStart: '02:00', breakEnd: '03:00', color: '#334155', isNightShift: true },
    ],
    leaveRequests: [
      [6, 'CUTI', -15, 3, 'APPROVED', 'Liburan keluarga'], [9, 'SAKIT', -11, 2, 'APPROVED', 'Sakit dan surat dokter'],
      [12, 'IZIN', -4, 1, 'PENDING', 'Keperluan keluarga'], [15, 'CUTI', 4, 2, 'PENDING', 'Acara keluarga'],
      [18, 'SAKIT', -24, 3, 'APPROVED', 'Rawat jalan'], [21, 'CUTI', -29, 4, 'REJECTED', 'Cuti bersamaan audit'],
      [8, 'CUTI', -8, 1, 'APPROVED', 'Urusan pribadi'], [14, 'IZIN', 1, 1, 'APPROVED', 'Menghadiri acara sekolah'],
    ],
    loans: [
      [8, 18000000, 6, 'Renovasi rumah'], [14, 9000000, 6, 'Pendidikan anak'], [20, 30000000, 12, 'Kendaraan operasional'],
    ],
    expenses: [
      [5, 'TRAVEL', 'Perjalanan dinas ke Surabaya', 2450000, 'APPROVED', 'MANUAL'],
      [8, 'MEAL', 'Konsumsi rapat produksi', 850000, 'COMPLETED', 'PAYROLL'],
      [11, 'TRANSPORTATION', 'Transport pengiriman sampel', 620000, 'PENDING', 'PAYROLL'],
      [14, 'OFFICE_SUPPLIES', 'Peralatan APD area produksi', 2750000, 'COMPLETED', 'MANUAL'],
      [17, 'TRAINING', 'Workshop K3 dan audit internal', 3250000, 'APPROVED', 'PAYROLL'],
      [20, 'UTILITIES', 'Listrik area gudang tambahan', 4100000, 'REJECTED', 'MANUAL'],
    ],
  },
];

const PLAN_DEFS = [
  {
    code: 'STANDARD', name: 'Standard', priceMonthly: 750000, priceAnnual: 7500000,
    maxEmployees: 50, maxStorageMb: 5120,
    features: { payroll: true, attendance: true, recruitment: false, analytics: false, apiAccess: false },
  },
  {
    code: 'PROFESSIONAL', name: 'Professional', priceMonthly: 1500000, priceAnnual: 15000000,
    maxEmployees: 200, maxStorageMb: 25600,
    features: { payroll: true, attendance: true, recruitment: true, analytics: true, apiAccess: false },
  },
  {
    code: 'ENTERPRISE', name: 'Enterprise', priceMonthly: 3500000, priceAnnual: 35000000,
    maxEmployees: 0, maxStorageMb: 0,
    features: { payroll: true, attendance: true, recruitment: true, analytics: true, apiAccess: true },
  },
];

const ROLES = [
  { key: 'Admin', name: 'Admin', description: 'Administrator tenant untuk konfigurasi dan operasional harian.' },
  { key: 'HR Manager', name: 'HR Manager', description: 'Mengelola karyawan, kehadiran, cuti, rekrutmen, dan kinerja.' },
  { key: 'Finance Manager', name: 'Finance Manager', description: 'Mengelola payroll, kompensasi, reimbursement, dan pinjaman.' },
  { key: 'Manager', name: 'Manager', description: 'Approval operasional tim dan penilaian kinerja.' },
  { key: 'Employee', name: 'Employee', description: 'Akses employee self-service untuk data dan pengajuan pribadi.' },
];

const HR_MODULES = new Set([
  'admin:audit', 'admin:branding', 'admin:entity', 'admin:feature-flag', 'admin:role', 'admin:user', 'admin:workflow',
  'analytics', 'announcements', 'assets', 'assets:disposal', 'assets:maintenance', 'assets:request', 'assets:transfer',
  'attendance', 'attendance:biometric', 'attendance:correction', 'attendance:live-tracking', 'attendance:period',
  'attendance:shift-rotation', 'attendance:territory', 'benefits', 'compensation', 'disciplinary-cases', 'documents',
  'employee', 'employee:employment', 'employee:medical', 'employee:movement', 'employee:organization',
  'employee-relations:bipartite', 'employee-relations:grievance', 'event-calendar', 'expense-claims', 'feedback360',
  'forms', 'helpdesk', 'holidays', 'idp', 'incident-reports', 'k3', 'learning', 'leave', 'leave-balances',
  'leave-requests', 'leave-types', 'lms', 'loans', 'manpower_planning', 'overtime', 'payroll:bpjs',
  'payroll:component', 'payroll:period', 'payroll:payslip', 'payroll:report', 'payroll:salary-component',
  'payroll:tax', 'performance', 'performance:calibration', 'performance:cycle', 'performance:goal',
  'performance:review', 'ppe-assignments', 'recruitment:application', 'recruitment:candidate',
  'recruitment:interview', 'recruitment:job', 'recruitment:offer', 'recruitment:onboarding',
  'recruitment:referral', 'recruitment:requisition', 'resignations', 'resignations:alumni',
  'resignations:clearance', 'rosters', 'severance', 'shifts', 'succession', 'thr',
]);

const FINANCE_MODULES = new Set([
  'analytics', 'announcements', 'assets', 'benefits', 'compensation', 'documents', 'ebupot', 'expense-claims',
  'loans', 'payroll:adjustment', 'payroll:bank-transfer', 'payroll:bpjs', 'payroll:component', 'payroll:payslip',
  'payroll:period', 'payroll:report', 'payroll:run', 'payroll:salary-component', 'payroll:tax', 'severance',
  'thr', 'wage',
]);

const MANAGER_FULL_MODULES = new Set([
  'attendance', 'attendance:correction', 'expense-claims', 'leave', 'leave-balances', 'leave-requests',
  'overtime', 'performance:goal', 'performance:review', 'recruitment:application', 'recruitment:interview',
]);
const MANAGER_READ_MODULES = new Set([
  'analytics', 'announcements', 'assets', 'compensation', 'documents', 'employee', 'employee:employment',
  'employee:organization', 'feedback360', 'helpdesk', 'idp', 'k3', 'learning', 'performance',
  'recruitment:job', 'recruitment:requisition', 'rosters', 'shifts', 'succession',
]);

function roleAllows(roleKey, moduleName, action) {
  if (roleKey === 'Admin') {
    return !moduleName.startsWith('platform:') && moduleName !== 'admin:tenant';
  }
  if (roleKey === 'HR Manager') {
    return moduleName.startsWith('ess:') || HR_MODULES.has(moduleName);
  }
  if (roleKey === 'Finance Manager') {
    if (FINANCE_MODULES.has(moduleName)) return true;
    if (moduleName.startsWith('ess:')) return action !== 'approve';
    return ['employee', 'attendance', 'leave', 'announcements', 'documents', 'analytics'].includes(moduleName) &&
      ['read', 'view', 'export'].includes(action);
  }
  if (roleKey === 'Manager') {
    if (moduleName.startsWith('ess:')) return action !== 'approve';
    if (MANAGER_FULL_MODULES.has(moduleName)) {
      return ['read', 'view', 'approve', 'update', 'create', 'submit', 'score', 'progress'].includes(action);
    }
    return MANAGER_READ_MODULES.has(moduleName) && ['read', 'view', 'dashboard'].includes(action);
  }
  if (roleKey === 'Employee') {
    if (moduleName.startsWith('ess:')) return action !== 'approve';
    if (moduleName === 'employee' || moduleName === 'attendance') return action === 'read';
    if (['leave', 'overtime', 'loans', 'expense-claims'].includes(moduleName)) return ['read', 'create'].includes(action);
    if (moduleName === 'payroll:payslip') return ['read', 'acknowledge'].includes(action);
    if (['benefits', 'performance', 'learning', 'announcements', 'documents'].includes(moduleName)) {
      return ['read', 'view', 'sign'].includes(action);
    }
    if (moduleName === 'forum') return ['view', 'create'].includes(action);
    if (moduleName === 'helpdesk') return ['view', 'create'].includes(action);
    return false;
  }
  return false;
}

function scopeForRole(roleKey) {
  if (roleKey === 'Manager') return 'DEPARTMENT';
  if (roleKey === 'Employee') return 'OWN';
  return 'ALL';
}

function employeeShiftIndex(spec, employeeIndex) {
  if (spec.id === 'demo-enterprise') {
    const position = spec.positions[employeeIndex % spec.positions.length];
    if (['PROD', 'QC', 'WH', 'MAINT'].includes(position.departmentCode)) return employeeIndex % 3;
    return 0;
  }
  if (spec.id === 'demo-profesional') return employeeIndex % 5 === 0 ? 1 : 0;
  return employeeIndex % 7 === 0 ? 1 : 0;
}

async function ensurePlans(tx) {
  const plans = {};
  for (const definition of PLAN_DEFS) {
    plans[definition.code] = await tx.subscriptionPlan.upsert({
      where: { code: definition.code },
      update: {},
      create: definition,
    });
  }
  return plans;
}

async function cleanupDemoTenants(tx) {
  const tenants = await tx.tenant.findMany({
    where: { id: { in: DEMO_TENANT_IDS } },
    select: { id: true },
  });
  if (tenants.length === 0) return;
  const tenantIds = tenants.map((item) => item.id);

  const employees = await tx.employee.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const employeeIds = employees.map((item) => item.id);
  const users = await tx.user.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const userIds = users.map((item) => item.id);
  const roles = await tx.role.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const roleIds = roles.map((item) => item.id);
  const rosters = await tx.roster.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const rosterIds = rosters.map((item) => item.id);
  const trainings = await tx.training.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const trainingIds = trainings.map((item) => item.id);
  const cycles = await tx.reviewCycle.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const cycleIds = cycles.map((item) => item.id);
  const applications = await tx.application.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const applicationIds = applications.map((item) => item.id);
  const loans = await tx.loan.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const loanIds = loans.map((item) => item.id);
  const assets = await tx.asset.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const assetIds = assets.map((item) => item.id);
  const runs = await tx.payrollRun.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true } });
  const runIds = runs.map((item) => item.id);

  await tx.auditLog.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.notification.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.announcement.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.employeeBenefit.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (loanIds.length) await tx.loanInstallment.deleteMany({ where: { loanId: { in: loanIds } } });
  await tx.loan.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.expenseClaim.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (assetIds.length) await tx.assetAssignment.deleteMany({ where: { assetId: { in: assetIds } } });
  await tx.asset.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (trainingIds.length) await tx.trainingParticipant.deleteMany({ where: { trainingId: { in: trainingIds } } });
  await tx.training.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (cycleIds.length) {
    await tx.rating.deleteMany({ where: { review: { cycleId: { in: cycleIds } } } });
  }
  await tx.goal.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.performanceReview.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.reviewCycle.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (applicationIds.length) {
    await tx.offer.deleteMany({ where: { applicationId: { in: applicationIds } } });
    await tx.interview.deleteMany({ where: { applicationId: { in: applicationIds } } });
  }
  await tx.application.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.candidate.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.jobPosting.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.jobRequisition.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.payslip.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (runIds.length) await tx.payrollRunItem.deleteMany({ where: { payrollRunId: { in: runIds } } });
  await tx.payrollRun.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.payrollPeriod.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.payrollComponent.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.leaveRequest.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.leaveBalance.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.leaveType.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.attendanceRecord.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (rosterIds.length) await tx.rosterEntry.deleteMany({ where: { rosterId: { in: rosterIds } } });
  await tx.roster.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.shift.deleteMany({ where: { tenantId: { in: tenantIds } } });
  if (employeeIds.length) await tx.employment.deleteMany({ where: { employeeId: { in: employeeIds } } });
  if (userIds.length) await tx.userRole.deleteMany({ where: { userId: { in: userIds } } });
  if (roleIds.length) await tx.rolePermission.deleteMany({ where: { roleId: { in: roleIds } } });
  await tx.user.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.employee.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.position.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.department.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.grade.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.organization.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.role.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.benefit.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.tenantBranding.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.featureFlag.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.invoice.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.tenantSubscription.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.tenantUsageSnapshot.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.taxConfig.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.bpjsConfig.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.tenantEntity.deleteMany({ where: { tenantId: { in: tenantIds } } });
  await tx.tenant.deleteMany({ where: { id: { in: tenantIds } } });
}

async function seedTenant(tx, spec, plan, permissions, passwordHash) {
  const tenantId = spec.id;
  const hqEntityId = `${tenantId}-entity-hq`;
  const branchEntityId = `${tenantId}-entity-branch`;
  const orgId = `${tenantId}-org`;
  const gradeId = (code) => `${tenantId}-grade-${code.toLowerCase()}`;
  const deptId = (code) => `${tenantId}-dept-${code.toLowerCase()}`;
  const positionId = (code) => `${tenantId}-pos-${code.toLowerCase()}`;
  const shiftId = (code) => `${tenantId}-shift-${code.toLowerCase()}`;
  const roleId = (key) => `${tenantId}-role-${slugify(key)}`;
  const userId = (index) => `${tenantId}-user-${pad(index, 3)}`;
  const employeeDbId = (index) => `${tenantId}-emp-${pad(index, 3)}`;
  const employeeCode = (index) => `${spec.prefix}-EMP-${pad(index, 3)}`;

  await tx.tenant.create({
    data: {
      id: tenantId,
      name: spec.name,
      domain: spec.domain,
      package: spec.package,
      status: 'ACTIVE',
      settings: {
        demo: true,
        industry: spec.industry,
        timezone: 'Asia/Jakarta',
        currency: 'IDR',
        address: spec.address,
        seedSource: 'scripts/seed-demo-tenants.js',
      },
    },
  });

  await tx.tenantEntity.createMany({
    data: spec.entities.map((entity, index) => ({
      id: index === 0 ? hqEntityId : branchEntityId,
      tenantId,
      name: entity.name,
      code: entity.code,
      parentId: index === 0 ? null : hqEntityId,
      address: entity.address,
      city: entity.city,
      province: entity.province,
      postalCode: index === 0 ? '12910' : '60291',
      timezone: 'Asia/Jakarta',
      npwp: `00.000.000.0-000.000 (DEMO-${spec.prefix})`,
      npwpName: spec.name,
      kppCode: `KPP-${spec.prefix}`,
    })),
  });

  await tx.organization.create({
    data: {
      id: orgId,
      tenantId,
      name: spec.name,
      code: `${spec.prefix}-ORG`,
      description: 'Struktur organisasi data demo.',
      level: 0,
      effectiveDate: new Date(Date.UTC(YEAR, 0, 1)),
      status: 'ACTIVE',
    },
  });

  await tx.grade.createMany({
    data: GRADES.map((grade) => ({
      id: gradeId(grade.code),
      tenantId,
      name: grade.name,
      code: grade.code,
      level: grade.level,
      description: `Grade demo ${grade.name}`,
      minSalary: grade.minSalary,
      maxSalary: grade.maxSalary,
      maxOvertimeHoursPerMonth: grade.level >= 5 ? 0 : 32,
      riskLevel: grade.riskLevel,
    })),
  });

  await tx.department.createMany({
    data: spec.departments.map((department) => ({
      id: deptId(department.code),
      tenantId,
      organizationId: orgId,
      entityId: hqEntityId,
      name: department.name,
      code: department.code,
      level: 0,
      effectiveDate: new Date(Date.UTC(YEAR, 0, 1)),
      status: 'ACTIVE',
      cutOffTime: '08:00',
      cutOffGraceMinutes: 15,
    })),
  });

  await tx.position.createMany({
    data: spec.positions.map((position) => ({
      id: positionId(position.code),
      tenantId,
      departmentId: deptId(position.departmentCode),
      name: position.name,
      code: position.code,
      gradeId: gradeId(position.gradeCode),
      description: `Jabatan demo: ${position.name}`,
      isHead: position.isHead,
      maxHeadCount: position.isHead ? 1 : null,
      riskLevel: position.riskLevel,
    })),
  });

  await tx.shift.createMany({
    data: spec.shifts.map((shift) => ({
      id: shiftId(shift.code),
      tenantId,
      name: shift.name,
      code: shift.code,
      startTime: shift.startTime,
      endTime: shift.endTime,
      breakStart: shift.breakStart || null,
      breakEnd: shift.breakEnd || null,
      gracePeriodMinutes: 15,
      lateThresholdMinutes: 30,
      earlyLeaveThresholdMinutes: 15,
      color: shift.color,
      isNightShift: Boolean(shift.isNightShift),
      status: 'ACTIVE',
    })),
  });

  const representativeEmails = {
    1: `admin@${spec.domain}`,
    2: `hr@${spec.domain}`,
    3: `finance@${spec.domain}`,
    4: `manager@${spec.domain}`,
    5: `employee@${spec.domain}`,
  };
  const roleKeyByIndex = (index) => {
    if (index === 1) return 'Admin';
    if (index === 2) return 'HR Manager';
    if (index === 3) return 'Finance Manager';
    if (index === 4) return 'Manager';
    return 'Employee';
  };
  const bankNames = ['BCA', 'MANDIRI', 'BNI', 'BRI', 'CIMB NIAGA'];
  const religions = ['Islam', 'Kristen Katolik', 'Kristen Protestan', 'Hindu', 'Buddha'];
  const maritalStatuses = ['SINGLE', 'MARRIED', 'MARRIED', 'SINGLE', 'DIVORCED'];

  const employees = [];
  const employments = [];
  const salaries = [];
  const users = [];
  const userRoles = [];
  for (let index = 0; index < spec.employeeCount; index += 1) {
    const number = index + 1;
    const [fullName, gender] = NAME_POOL[(index + spec.nameOffset) % NAME_POOL.length];
    const position = spec.positions[index % spec.positions.length];
    const email = representativeEmails[number] || `${slugify(fullName)}.${pad(number, 2)}@${spec.domain}`;
    const maritalStatus = maritalStatuses[index % maritalStatuses.length];
    const employmentType = index < 5 ? 'PERMANENT' : index % 7 === 3 ? 'CONTRACT' : index % 11 === 5 ? 'PROBATION' : 'PERMANENT';
    const startDate = new Date(Date.UTC(2018 + (index % 8), (index * 3) % 12, 1 + (index % 24)));
    const salary = position.baseSalary + (index % 5) * 250000;
    const salaryFields = process.env.SALARY_ENCRYPTION_ENABLED === 'true'
      ? { salary: null, salaryEnc: encryptValue(salary) }
      : { salary };
    const employeeRow = {
      id: employeeDbId(number),
      tenantId,
      employeeId: employeeCode(number),
      fullName,
      email,
      phone: `0812${String(10000000 + index * 137).slice(0, 8)}`,
      alternativePhone: null,
      birthDate: new Date(Date.UTC(1985 + (index % 16), index % 12, 5 + (index % 20))),
      birthPlace: ['Jakarta', 'Bandung', 'Surabaya', 'Semarang', 'Medan'][index % 5],
      gender,
      religion: religions[index % religions.length],
      maritalStatus,
      ptkpCategory: maritalStatus === 'MARRIED' ? (index % 3 === 0 ? 'K/2' : 'K/1') : 'TK/0',
      unionStatus: 'NONE',
      bankName: bankNames[index % bankNames.length],
      bankAccountNumber: `DEMO${pad(number, 6)}`,
      bankAccountName: fullName,
      bloodType: ['A', 'B', 'O', 'AB'][index % 4],
      address: `${spec.address}`,
      city: spec.city,
      province: spec.province,
      postalCode: index % 2 === 0 ? '12910' : '60291',
      emergencyContact: 'Kontak Darurat Demo',
      emergencyPhone: `0813${String(20000000 + index * 149).slice(0, 8)}`,
      status: 'ACTIVE',
      startDate,
      notes: 'Data karyawan dummy untuk keperluan demo.',
    };
    employees.push(employeeRow);
    salaries.push(salary);
    users.push({
      id: userId(number),
      tenantId,
      email,
      passwordHash,
      fullName,
      phone: employeeRow.phone,
      locale: 'id',
      status: 'ACTIVE',
      employeeId: employeeDbId(number),
      isPlatformAdmin: false,
    });
    userRoles.push({ userId: userId(number), roleId: roleId(roleKeyByIndex(number)), entityId: hqEntityId });
    employments.push({
      id: `${tenantId}-employment-${pad(number, 3)}`,
      employeeId: employeeDbId(number),
      positionId: positionId(position.code),
      departmentId: deptId(position.departmentCode),
      gradeId: gradeId(position.gradeCode),
      entityId: hqEntityId,
      type: employmentType,
      startDate,
      endDate: employmentType === 'PERMANENT' ? null : addDays(startDate, 365),
      isActive: true,
      salaryCurrency: 'IDR',
      ...salaryFields,
    });
  }

  await tx.employee.createMany({ data: employees });
  await tx.user.createMany({ data: users });
  await tx.role.createMany({
    data: ROLES.map((role) => ({
      id: roleId(role.key),
      tenantId,
      name: role.name,
      description: role.description,
      isSystem: role.key === 'Admin',
    })),
  });

  const seenRolePermissions = new Set();
  const rolePermissions = [];
  for (const role of ROLES) {
    for (const permission of permissions) {
      if (!roleAllows(role.key, permission.module, permission.action)) continue;
      const key = `${role.key}|${permission.id}`;
      if (seenRolePermissions.has(key)) continue;
      seenRolePermissions.add(key);
      rolePermissions.push({
        roleId: roleId(role.key),
        permissionId: permission.id,
        scope: scopeForRole(role.key),
      });
    }
  }
  await tx.rolePermission.createMany({ data: rolePermissions });
  await tx.userRole.createMany({ data: userRoles });
  await tx.employment.createMany({ data: employments });

  for (const department of spec.departments) {
    const head = employees.find((employee, index) =>
      spec.positions[index % spec.positions.length].departmentCode === department.code &&
      spec.positions[index % spec.positions.length].isHead,
    );
    if (!head) continue;
    await tx.department.update({ where: { id: deptId(department.code) }, data: { headEmployeeId: head.id } });
  }
  await tx.organization.update({ where: { id: orgId }, data: { headUserId: userId(1) } });

  return {
    tenantId,
    employees,
    salaries,
    users,
    hqEntityId,
    orgId,
    gradeId,
    deptId,
    positionId,
    shiftId,
    roleId,
    userId,
    employeeDbId,
    employeeCode,
    plan,
  };
}

async function seedLeaveAndAttendance(tx, spec, ctx) {
  const tenantId = ctx.tenantId;
  const leaveType = (code) => `${tenantId}-leave-type-${code.toLowerCase()}`;
  const leaveDefinitions = [
    { code: 'CUTI', name: 'Cuti Tahunan', isPaid: true, entitlement: 12, deduct: true, document: false, carry: 5 },
    { code: 'SAKIT', name: 'Cuti Sakit', isPaid: true, entitlement: 12, deduct: true, document: true, carry: 0 },
    { code: 'IZIN', name: 'Izin Pribadi', isPaid: false, entitlement: 0, deduct: false, document: false, carry: 0 },
    { code: 'MELAHIRKAN', name: 'Cuti Melahirkan', isPaid: true, entitlement: 90, deduct: true, document: true, carry: 0 },
    { code: 'DARURAT', name: 'Cuti Darurat', isPaid: true, entitlement: 3, deduct: false, document: false, carry: 0 },
  ];
  await tx.leaveType.createMany({
    data: leaveDefinitions.map((item) => ({
      id: leaveType(item.code),
      tenantId,
      name: item.name,
      code: item.code,
      description: `Jenis cuti demo ${item.name}`,
      isPaid: item.isPaid,
      allowNegativeBalance: false,
      maxConsecutiveDays: item.entitlement || 12,
      requiresDocument: item.document,
      carryForwardLimit: item.carry,
      genderRestriction: item.code === 'MELAHIRKAN' ? 'FEMALE' : null,
      isBalanceDeducting: item.deduct,
      sameDayApproval: item.code === 'IZIN' || item.code === 'DARURAT',
      annualEntitlementDays: item.entitlement || null,
      isActive: true,
    })),
  });

  const leaveRequests = spec.leaveRequests.map((entry, index) => {
    const [employeeNumber, typeCode, offset, days, status, reason] = entry;
    const startDate = addDays(TODAY, offset);
    return {
      id: `${tenantId}-leave-request-${pad(index + 1, 3)}`,
      tenantId,
      employeeId: ctx.employeeDbId(employeeNumber),
      leaveTypeId: leaveType(typeCode),
      startDate,
      endDate: addDays(startDate, days - 1),
      totalDays: days,
      reason,
      status,
      approvedBy: status === 'APPROVED' ? ctx.employeeDbId(2) : null,
      approvedAt: status === 'APPROVED' ? addDays(startDate, -1) : null,
      rejectedReason: status === 'REJECTED' ? 'Kuota tim tidak memungkinkan pada periode tersebut (dummy).' : null,
      isUrgent: typeCode === 'DARURAT',
      createdAt: addDays(startDate, -5),
    };
  });
  await tx.leaveRequest.createMany({ data: leaveRequests });

  const balances = [];
  for (let employeeNumber = 1; employeeNumber <= ctx.employees.length; employeeNumber += 1) {
    for (const code of ['CUTI', 'SAKIT']) {
      const related = leaveRequests.filter((request) =>
        request.employeeId === ctx.employeeDbId(employeeNumber) && request.leaveTypeId === leaveType(code));
      const used = related
        .filter((request) => ['APPROVED', 'COMPLETED'].includes(request.status))
        .reduce((sum, request) => sum + Number(request.totalDays), 0);
      const pending = related
        .filter((request) => request.status === 'PENDING')
        .reduce((sum, request) => sum + Number(request.totalDays), 0);
      const definition = leaveDefinitions.find((item) => item.code === code);
      balances.push({
        id: `${tenantId}-leave-balance-${code.toLowerCase()}-${pad(employeeNumber, 3)}`,
        tenantId,
        employeeId: ctx.employeeDbId(employeeNumber),
        leaveTypeId: leaveType(code),
        year: YEAR,
        totalEntitled: definition.entitlement,
        totalUsed: used,
        totalPending: pending,
        carryForward: code === 'CUTI' ? 2 : 0,
        debtCarry: 0,
      });
    }
  }
  await tx.leaveBalance.createMany({ data: balances });

  const previousPeriodKey = periodKey(PREV_YEAR, PREV_MONTH);
  const rosterId = `${tenantId}-roster-${previousPeriodKey}`;
  const previousMonthStart = new Date(Date.UTC(PREV_YEAR, PREV_MONTH, 1));
  const previousMonthEnd = new Date(Date.UTC(PREV_YEAR, PREV_MONTH + 1, 0));
  const rosterEntries = [];
  for (let cursor = new Date(previousMonthStart); cursor <= previousMonthEnd; cursor = addDays(cursor, 1)) {
    if (!spec.workDays.includes(cursor.getUTCDay())) continue;
    for (let employeeNumber = 1; employeeNumber <= ctx.employees.length; employeeNumber += 1) {
      const shiftIndex = employeeShiftIndex(spec, employeeNumber - 1);
      rosterEntries.push({
        id: `${tenantId}-roster-entry-${pad(employeeNumber, 3)}-${dateKey(cursor)}`,
        rosterId,
        employeeId: ctx.employeeDbId(employeeNumber),
        shiftId: ctx.shiftId(spec.shifts[shiftIndex].code),
        date: cursor,
        status: 'SCHEDULED',
      });
    }
  }
  await tx.roster.create({
    data: {
      id: rosterId,
      tenantId,
      name: `Jadwal Kerja ${periodLabel(PREV_YEAR, PREV_MONTH)}`,
      description: 'Roster demo yang sudah dipublikasikan.',
      startDate: previousMonthStart,
      endDate: previousMonthEnd,
      rotationPattern: spec.shifts.map((shift) => ({ code: shift.code, name: shift.name })),
      status: 'PUBLISHED',
      isPublished: true,
      publishedAt: addDays(previousMonthStart, -3),
      publishedById: ctx.userId(1),
    },
  });
  await tx.rosterEntry.createMany({ data: rosterEntries });

  const approvedLeaveDays = new Map();
  for (const request of leaveRequests) {
    if (request.status !== 'APPROVED') continue;
    for (let offset = 0; offset < Number(request.totalDays); offset += 1) {
      approvedLeaveDays.set(`${request.employeeId}:${dateKey(addDays(request.startDate, offset))}`, request);
    }
  }

  const attendanceRecords = [];
  const methodsByTenant = {
    'demo-standar': ['GPS', 'QR'],
    'demo-profesional': ['QR', 'FACE'],
    'demo-enterprise': ['FINGERPRINT', 'GPS'],
  };
  const methods = methodsByTenant[tenantId] || ['GPS', 'MANUAL'];
  for (let dayOffset = -29; dayOffset <= 0; dayOffset += 1) {
    const date = addDays(TODAY, dayOffset);
    if (!spec.workDays.includes(date.getUTCDay())) continue;
    for (let employeeNumber = 1; employeeNumber <= ctx.employees.length; employeeNumber += 1) {
      const employeeId = ctx.employeeDbId(employeeNumber);
      const key = `${employeeId}:${dateKey(date)}`;
      const leaveRequest = approvedLeaveDays.get(key);
      const shift = spec.shifts[employeeShiftIndex(spec, employeeNumber - 1)];
      const pattern = (employeeNumber * 17 + Math.abs(dayOffset) * 11) % 100;
      let status = 'PRESENT';
      if (pattern >= 92) status = 'ABSENT';
      else if (pattern >= 88) status = 'BUSINESS_TRIP';
      else if (pattern >= 84) status = 'REMOTE';
      else if (pattern >= 78) status = 'LATE';
      else if (pattern >= 74) status = 'EARLY_LEAVE';
      else if (pattern >= 70) status = 'OVERTIME';

      const isLeave = Boolean(leaveRequest);
      const noClock = isLeave || status === 'ABSENT';
      const clockIn = noClock ? null : addMinutes(dateAt(date, shift.startTime), status === 'LATE' ? 45 : 3);
      const clockOut = noClock ? null : addMinutes(
        dateAt(date, shift.endTime, shift.isNightShift ? 1 : 0),
        status === 'EARLY_LEAVE' ? -35 : status === 'OVERTIME' ? 120 : 5,
      );
      attendanceRecords.push({
        id: `${tenantId}-attendance-${pad(employeeNumber, 3)}-${dateKey(date)}`,
        tenantId,
        employeeId,
        date,
        clockIn,
        clockOut,
        clockInMethod: noClock ? null : methods[employeeNumber % methods.length],
        clockOutMethod: noClock ? null : methods[(employeeNumber + 1) % methods.length],
        clockInLat: noClock ? null : -6.2 - (employeeNumber % 5) / 100,
        clockInLng: noClock ? null : 106.8 + (employeeNumber % 7) / 100,
        clockInAccuracy: noClock ? null : 8 + (employeeNumber % 5),
        shiftId: ctx.shiftId(shift.code),
        status: isLeave ? 'LEAVE' : status,
        lateMinutes: status === 'LATE' ? 45 : null,
        earlyLeaveMinutes: status === 'EARLY_LEAVE' ? 35 : null,
        overtimeMinutes: status === 'OVERTIME' ? 120 : null,
        notes: isLeave ? 'Cuti disetujui pada tanggal ini (dummy).' : null,
        isApproved: dayOffset <= -3,
        approvedBy: dayOffset <= -3 ? ctx.userId(2) : null,
        approvedAt: dayOffset <= -3 ? addDays(date, 1) : null,
      });
    }
  }
  await tx.attendanceRecord.createMany({ data: attendanceRecords });

  return { leaveRequests, leaveTypes: leaveDefinitions.map((item) => item.code), attendanceCount: attendanceRecords.length };
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

async function seedLoans(tx, spec, ctx) {
  const loans = [];
  const installments = [];
  const paidInstallmentIds = [];
  const loanByEmployee = new Map();
  for (let index = 0; index < spec.loans.length; index += 1) {
    const [employeeNumber, amount, installmentCount, purpose] = spec.loans[index];
    const loanId = `${ctx.tenantId}-loan-${pad(index + 1, 3)}`;
    const installmentAmount = round(amount / installmentCount);
    const paidCount = Math.min(2, installmentCount - 1);
    const remainingBalance = amount - paidCount * installmentAmount;
    loans.push({
      id: loanId,
      tenantId: ctx.tenantId,
      employeeId: ctx.employeeDbId(employeeNumber),
      amount,
      installmentCount,
      installmentAmount,
      purpose,
      status: 'APPROVED',
      approvedBy: ctx.employeeDbId(2),
      approvedAt: addDays(TODAY, -60),
      startDeductionFrom: periodKey(PREV_YEAR, PREV_MONTH),
      remainingBalance,
      notes: 'Pinjaman dummy untuk demo payroll.',
    });
    loanByEmployee.set(employeeNumber, installmentAmount);
    for (let installmentNumber = 1; installmentNumber <= installmentCount; installmentNumber += 1) {
      const installmentId = `${loanId}-installment-${pad(installmentNumber, 2)}`;
      const status = installmentNumber <= paidCount ? 'PAID' : 'PENDING';
      const monthDate = new Date(Date.UTC(YEAR, MONTH - (installmentCount - installmentNumber), 1));
      installments.push({
        id: installmentId,
        loanId,
        periodName: periodKey(monthDate.getUTCFullYear(), monthDate.getUTCMonth()),
        amount: installmentAmount,
        status,
        paidAt: status === 'PAID' ? addDays(monthDate, 5) : null,
      });
      if (status === 'PAID') paidInstallmentIds.push(installmentId);
    }
  }
  await tx.loan.createMany({ data: loans });
  await tx.loanInstallment.createMany({ data: installments });
  return { loanByEmployee, paidInstallmentIds };
}

async function seedPayroll(tx, spec, ctx, loanData) {
  const tenantId = ctx.tenantId;
  const componentId = (code) => `${tenantId}-payroll-component-${code.toLowerCase()}`;
  const componentDefinitions = [
    { code: 'BASIC', name: 'Gaji Pokok', type: 'EARNING', category: 'FIXED', method: 'FIXED', taxable: true },
    { code: 'TRANSPORT', name: 'Tunjangan Transport', type: 'ALLOWANCE', category: 'FIXED', method: 'FIXED', amount: 750000, taxable: true },
    { code: 'MEAL', name: 'Tunjangan Makan', type: 'ALLOWANCE', category: 'FIXED', method: 'FIXED', amount: 500000, taxable: true },
    { code: 'OVERTIME', name: 'Lembur', type: 'OVERTIME', category: 'VARIABLE', method: 'FORMULA', taxable: true },
    { code: 'BPJS_KES', name: 'BPJS Kesehatan Karyawan', type: 'BPJS_KES', category: 'FIXED', method: 'PERCENTAGE', percentage: 1, taxable: false },
    { code: 'BPJS_KET', name: 'BPJS Ketenagakerjaan Karyawan', type: 'BPJS_KET', category: 'FIXED', method: 'PERCENTAGE', percentage: 2, taxable: false },
    { code: 'PPH21', name: 'PPh21', type: 'PPH21', category: 'FIXED', method: 'PERCENTAGE', percentage: 5, taxable: false },
    { code: 'LOAN', name: 'Potongan Pinjaman', type: 'LOAN', category: 'FIXED', method: 'FIXED', taxable: false },
  ];
  await tx.payrollComponent.createMany({
    data: componentDefinitions.map((component, index) => ({
      id: componentId(component.code),
      tenantId,
      name: component.name,
      code: component.code,
      type: component.type,
      category: component.category,
      description: `Komponen payroll dummy ${component.name}`,
      calculationMethod: component.method,
      defaultValue: component.amount ?? null,
      percentage: component.percentage ?? null,
      sortOrder: index + 1,
      isTaxable: component.taxable,
      isProrated: false,
      isActive: true,
    })),
  });

  const previousKey = periodKey(PREV_YEAR, PREV_MONTH);
  const currentKey = periodKey(YEAR, MONTH);
  const previousStart = new Date(Date.UTC(PREV_YEAR, PREV_MONTH, 1));
  const previousEnd = new Date(Date.UTC(PREV_YEAR, PREV_MONTH + 1, 0, 23, 59, 59));
  const currentStart = new Date(Date.UTC(YEAR, MONTH, 1));
  const currentEnd = new Date(Date.UTC(YEAR, MONTH + 1, 0, 23, 59, 59));
  const previousPeriodId = `${tenantId}-payroll-period-${previousKey}`;
  const currentPeriodId = `${tenantId}-payroll-period-${currentKey}`;
  await tx.payrollPeriod.createMany({
    data: [
      { id: previousPeriodId, tenantId, name: periodLabel(PREV_YEAR, PREV_MONTH), startDate: previousStart, endDate: previousEnd, status: 'CLOSED', closedBy: ctx.userId(1), closedAt: addDays(currentStart, 1) },
      { id: currentPeriodId, tenantId, name: periodLabel(YEAR, MONTH), startDate: currentStart, endDate: currentEnd, status: 'OPEN' },
    ],
  });

  const runs = [
    {
      key: previousKey,
      id: `${tenantId}-payroll-run-${previousKey}`,
      periodId: previousPeriodId,
      name: `Payroll ${periodLabel(PREV_YEAR, PREV_MONTH)}`,
      status: 'LOCKED',
      processedAt: addDays(previousEnd, 2),
      approvedAt: addDays(previousEnd, 3),
    },
    {
      key: currentKey,
      id: `${tenantId}-payroll-run-${currentKey}`,
      periodId: currentPeriodId,
      name: `Payroll ${periodLabel(YEAR, MONTH)}`,
      status: 'DRAFT',
      processedAt: null,
      approvedAt: null,
    },
  ];

  const runItems = [];
  const payslips = [];
  const payrollItems = [];
  const runTotals = new Map();
  for (const run of runs) {
    let totalNet = 0;
    for (let employeeNumber = 1; employeeNumber <= ctx.employees.length; employeeNumber += 1) {
      const employee = ctx.employees[employeeNumber - 1];
      const salary = Number(ctx.salaries[employeeNumber - 1] || 0);
      const transport = 750000;
      const meal = 500000;
      const overtime = employeeNumber % 5 === 0 ? 250000 : 0;
      const gross = salary + transport + meal + overtime;
      const bpjsKes = round(salary * 0.01);
      const bpjsKet = round(salary * 0.02);
      const pph21 = round(gross * 0.05);
      const loanDeduction = loanData.loanByEmployee.get(employeeNumber) || 0;
      const deductions = bpjsKes + bpjsKet + pph21 + loanDeduction;
      const net = gross - deductions;
      totalNet += net;

      const componentsForPayslip = [
        [componentDefinitions[0].code, salary, 'Gaji pokok bulanan'],
        [componentDefinitions[1].code, transport, 'Tunjangan transport'],
        [componentDefinitions[2].code, meal, 'Tunjangan makan'],
      ];
      if (overtime) componentsForPayslip.push([componentDefinitions[3].code, overtime, 'Lembur periode berjalan']);
      componentsForPayslip.push(
        [componentDefinitions[4].code, bpjsKes, 'Iuran BPJS Kesehatan karyawan'],
        [componentDefinitions[5].code, bpjsKet, 'Iuran BPJS Ketenagakerjaan karyawan'],
        [componentDefinitions[6].code, pph21, 'PPh21 berdasar skema demo'],
      );
      if (loanDeduction) componentsForPayslip.push([componentDefinitions[7].code, loanDeduction, 'Angsuran pinjaman karyawan']);

      const payslipId = `${tenantId}-payslip-${run.key}-${pad(employeeNumber, 3)}`;
      runItems.push({
        id: `${tenantId}-payroll-run-item-${run.key}-${pad(employeeNumber, 3)}`,
        payrollRunId: run.id,
        employeeId: ctx.employeeDbId(employeeNumber),
        grossSalary: gross,
        netSalary: net,
        status: 'calculated',
      });
      payslips.push({
        id: payslipId,
        tenantId,
        runId: run.id,
        employeeId: ctx.employeeDbId(employeeNumber),
        baseSalary: salary,
        grossPay: gross,
        totalDeductions: deductions,
        netPay: net,
        bankTransferCode: `BATCH-${spec.prefix}-${run.key}`,
        status: run.key === previousKey ? (employeeNumber % 5 === 0 ? 'PUBLISHED' : 'ACKNOWLEDGED') : 'DRAFT',
        employeeNotes: 'Slip gaji dummy untuk demo.',
        emailedAt: run.key === previousKey ? addDays(previousEnd, 4) : null,
        emailTo: employee.email,
      });
      for (let itemIndex = 0; itemIndex < componentsForPayslip.length; itemIndex += 1) {
        const [componentCode, amount, description] = componentsForPayslip[itemIndex];
        payrollItems.push({
          id: `${payslipId}-item-${pad(itemIndex + 1, 2)}`,
          payslipId,
          componentId: componentId(componentCode),
          amount,
          calculationBasis: componentCode === 'BASIC' ? String(salary) : 'payroll-demo',
          description,
        });
      }
    }
    runTotals.set(run.id, totalNet);
  }

  await tx.payrollRun.createMany({
    data: runs.map((run) => ({
      id: run.id,
      tenantId,
      periodId: run.periodId,
      name: run.name,
      status: run.status,
      totalEmployees: ctx.employees.length,
      totalAmount: runTotals.get(run.id),
      approvedBy: run.key === previousKey ? ctx.userId(1) : null,
      approvedAt: run.approvedAt,
      processedAt: run.processedAt,
      notes: 'Run payroll dummy untuk demo.',
    })),
  });
  if (loanData.paidInstallmentIds.length) {
    await tx.loanInstallment.updateMany({
      where: { id: { in: loanData.paidInstallmentIds } },
      data: { payrollRunId: runs[0].id },
    });
  }
  await tx.payrollRunItem.createMany({ data: runItems });
  await tx.payslip.createMany({ data: payslips });
  await tx.payrollItem.createMany({ data: payrollItems });
  return { payrollRuns: runs.length, payslips: payslips.length };
}

async function seedRecruitment(tx, spec, ctx) {
  const tenantId = ctx.tenantId;
  const hiringPositions = spec.positions.filter((position) => position.isHead).slice(0, 3);
  const requisitions = [];
  const postings = [];
  for (let index = 0; index < hiringPositions.length; index += 1) {
    const position = hiringPositions[index];
    const requisitionId = `${tenantId}-requisition-${pad(index + 1, 2)}`;
    const postingId = `${tenantId}-job-posting-${pad(index + 1, 2)}`;
    requisitions.push({
      id: requisitionId,
      tenantId,
      title: `Kebutuhan ${position.name}`,
      departmentId: ctx.deptId(position.departmentCode),
      status: 'approved',
      approvedBy: ctx.employeeDbId(4),
      createdAt: addDays(TODAY, -30 + index),
    });
    postings.push({
      id: postingId,
      tenantId,
      requisitionId,
      positionId: ctx.positionId(position.code),
      title: position.name,
      description: `Lowongan demo untuk posisi ${position.name} di ${spec.name}.`,
      requirements: 'Pengalaman relevan, kemampuan komunikasi baik, dan orientasi hasil. (dummy)',
      responsibilities: 'Mengelola proses sesuai role, berkolaborasi lintas tim, dan melaporkan hasil kerja.',
      minSalary: position.baseSalary,
      maxSalary: position.baseSalary * 1.4,
      employmentType: 'FULL_TIME',
      location: spec.city,
      closingDate: addDays(TODAY, 30 - index),
      slots: 1,
      filledSlots: 0,
      status: 'PUBLISHED',
      postedAt: addDays(TODAY, -12 + index),
      channels: ['CAREER_PAGE', 'LINKEDIN'],
      shareToken: `${spec.prefix}-DEMO-JOB-${index + 1}-${tenantId}`,
    });
  }
  await tx.jobRequisition.createMany({ data: requisitions });
  await tx.jobPosting.createMany({ data: postings });

  const statuses = ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'REJECTED', 'ACCEPTED'];
  const candidates = [];
  const applications = [];
  for (let index = 0; index < statuses.length; index += 1) {
    const [fullName] = NAME_POOL[(index + spec.nameOffset + 20) % NAME_POOL.length];
    const parts = fullName.split(' ');
    const candidateId = `${tenantId}-candidate-${pad(index + 1, 2)}`;
    candidates.push({
      id: candidateId,
      tenantId,
      firstName: parts[0],
      lastName: parts.slice(1).join(' ') || 'Demo',
      email: `${spec.prefix.toLowerCase()}.pelamar${index + 1}@example.com`,
      phone: `0814${String(30000000 + index * 211).slice(0, 8)}`,
      source: index % 2 === 0 ? 'LINKEDIN' : 'CAREER_PAGE',
      currentCompany: 'Perusahaan fiktif (dummy)',
      currentPosition: 'Staff',
      aiScore: 60 + ((index * 7) % 35),
      status: statuses[index] === 'ACCEPTED' ? 'HIRED' : statuses[index] === 'REJECTED' ? 'REJECTED' : 'ACTIVE',
      talentPool: index % 3 === 0,
      createdAt: addDays(TODAY, -20 + index),
    });
    applications.push({
      id: `${tenantId}-application-${pad(index + 1, 2)}`,
      tenantId,
      jobPostingId: postings[index % postings.length].id,
      candidateId,
      status: statuses[index],
      expectedSalary: hiringPositions[index % hiringPositions.length].baseSalary * 1.1,
      notes: 'Lamaran data dummy untuk demo rekrutmen.',
      appliedAt: addDays(TODAY, -18 + index),
    });
  }
  await tx.candidate.createMany({ data: candidates });
  await tx.application.createMany({ data: applications });

  const interviewApplicationIndexes = [2, 3, 5];
  const interviews = interviewApplicationIndexes.map((applicationIndex, index) => ({
    id: `${tenantId}-interview-${pad(index + 1, 2)}`,
    applicationId: `${tenantId}-application-${pad(applicationIndex + 1, 2)}`,
    stage: index === 2 ? 2 : 1,
    type: index === 1 ? 'OFFLINE' : 'ONLINE',
    interviewerId: ctx.employeeDbId(4),
    scheduledAt: addDays(TODAY, 3 + index * 2),
    durationMinutes: 45,
    location: index === 1 ? `${spec.name} - ${spec.city}` : null,
    meetingLink: index === 1 ? null : 'https://meet.example.invalid/demo-interview',
    score: index === 2 ? 4.2 : null,
    status: index === 2 ? 'COMPLETED' : 'SCHEDULED',
    feedback: index === 2 ? 'Komunikasi dan pengalaman sesuai kebutuhan tim (dummy).' : null,
  }));
  await tx.interview.createMany({ data: interviews });

  const offers = [3, 5].map((applicationIndex, index) => ({
    id: `${tenantId}-offer-${pad(index + 1, 2)}`,
    applicationId: `${tenantId}-application-${pad(applicationIndex + 1, 2)}`,
    version: 1,
    baseSalary: hiringPositions[index % hiringPositions.length].baseSalary,
    allowance: 1500000,
    benefitDescription: 'BPJS Kesehatan, BPJS Ketenagakerjaan, dan tunjangan transport (dummy).',
    joinDate: addDays(TODAY, 30 + index * 7),
    status: index === 0 ? 'SENT' : 'ACCEPTED',
    sentAt: addDays(TODAY, -2 + index),
    acceptedAt: index === 1 ? addDays(TODAY, -1) : null,
    notes: 'Penawaran dummy untuk demo.',
  }));
  await tx.offer.createMany({ data: offers });
  return { jobPostings: postings.length, applications: applications.length };
}

async function seedPerformanceAndTraining(tx, spec, ctx) {
  const tenantId = ctx.tenantId;
  const cycleId = `${tenantId}-review-cycle-h2-${YEAR}`;
  await tx.reviewCycle.create({
    data: {
      id: cycleId,
      tenantId,
      name: `Penilaian Kinerja Semester II ${YEAR}`,
      period: `H2_${YEAR}`,
      startDate: new Date(Date.UTC(YEAR, 6, 1)),
      endDate: new Date(Date.UTC(YEAR, 11, 31)),
      type: 'SEMI_ANNUAL',
      status: 'IN_PROGRESS',
    },
  });

  const reviews = [];
  const ratings = [];
  const goals = [];
  const competencies = ['Kualitas Kerja', 'Kolaborasi', 'Inisiatif', 'Kepemimpinan'];
  for (let employeeNumber = 1; employeeNumber <= ctx.employees.length; employeeNumber += 1) {
    const reviewId = `${tenantId}-review-${pad(employeeNumber, 3)}`;
    const reviewerNumber = employeeNumber === 1 ? 2 : employeeNumber === 2 ? 1 : 4;
    const overallScore = 3.4 + ((employeeNumber * 7) % 14) / 10;
    const status = employeeNumber % 4 === 0 ? 'IN_PROGRESS' : 'COMPLETED';
    reviews.push({
      id: reviewId,
      tenantId,
      cycleId,
      employeeId: ctx.employeeDbId(employeeNumber),
      reviewerId: ctx.employeeDbId(reviewerNumber),
      reviewerType: 'MANAGER',
      overallScore,
      summary: `Ringkasan penilaian kinerja dummy untuk ${ctx.employees[employeeNumber - 1].fullName}.`,
      strengths: 'Konsistensi, tanggung jawab, dan kolaborasi tim.',
      improvements: 'Peningkatan dokumentasi dan pengambilan keputusan berbasis data.',
      status,
      submittedAt: status === 'COMPLETED' ? addDays(TODAY, -10) : null,
    });
    for (let competencyIndex = 0; competencyIndex < competencies.length; competencyIndex += 1) {
      ratings.push({
        id: `${reviewId}-rating-${competencyIndex + 1}`,
        reviewId,
        competency: competencies[competencyIndex],
        score: Math.max(3, Math.min(5, overallScore - 0.3 + competencyIndex * 0.15)),
        weight: 1,
        description: 'Penilaian kompetensi dummy.',
      });
    }
    if (employeeNumber <= 10) {
      for (let goalIndex = 0; goalIndex < 2; goalIndex += 1) {
        goals.push({
          id: `${tenantId}-goal-${pad(employeeNumber, 3)}-${goalIndex + 1}`,
          tenantId,
          employeeId: ctx.employeeDbId(employeeNumber),
          reviewId,
          title: goalIndex === 0 ? 'Tingkatkan kualitas delivery' : 'Perkuat kolaborasi lintas tim',
          description: 'Tujuan kinerja dummy untuk keperluan demo.',
          metric: goalIndex === 0 ? 'On-time delivery (%)' : 'Skor kolaborasi internal',
          targetValue: goalIndex === 0 ? 95 : 4.2,
          actualValue: goalIndex === 0 ? 88 + (employeeNumber % 8) : 3.8 + (employeeNumber % 4) / 10,
          startDate: new Date(Date.UTC(YEAR, 6, 1)),
          endDate: new Date(Date.UTC(YEAR, 11, 20)),
          status: employeeNumber % 3 === 0 ? 'ACHIEVED' : 'IN_PROGRESS',
          approvedById: ctx.employeeDbId(4),
        });
      }
    }
  }
  await tx.performanceReview.createMany({ data: reviews });
  await tx.rating.createMany({ data: ratings });
  await tx.goal.createMany({ data: goals });

  const trainingDefinitions = [
    { code: 'K3', title: 'Pelatihan Keselamatan & Kesehatan Kerja', category: 'K3', type: 'INTERNAL', provider: 'Internal HSE', status: 'COMPLETED', start: -45, end: -44, cost: 2500000, participantStatus: 'COMPLETED' },
    { code: 'LEAD', title: 'Leadership Fundamentals', category: 'MANAGEMENT', type: 'EXTERNAL', provider: 'Demo Training Partner', status: 'IN_PROGRESS', start: -10, end: 2, cost: 4200000, participantStatus: 'ATTENDED' },
    { code: 'COMPLIANCE', title: 'Kepatuhan Data & Ketenagakerjaan', category: 'COMPLIANCE', type: 'ONLINE', provider: 'Demo Learning', status: 'PLANNED', start: 20, end: 21, cost: 1200000, participantStatus: 'REGISTERED' },
  ];
  const trainings = [];
  const participants = [];
  for (let index = 0; index < trainingDefinitions.length; index += 1) {
    const definition = trainingDefinitions[index];
    const trainingId = `${tenantId}-training-${definition.code.toLowerCase()}`;
    trainings.push({
      id: trainingId,
      tenantId,
      title: definition.title,
      description: 'Pelatihan dummy untuk demonstrasi modul training.',
      category: definition.category,
      type: definition.type,
      provider: definition.provider,
      startDate: addDays(TODAY, definition.start),
      endDate: addDays(TODAY, definition.end),
      cost: definition.cost,
      capacity: 15,
      status: definition.status,
    });
    for (let participantIndex = 1; participantIndex <= 10; participantIndex += 1) {
      const employeeNumber = ((participantIndex + index * 3 - 1) % ctx.employees.length) + 1;
      participants.push({
        id: `${trainingId}-participant-${pad(participantIndex, 2)}`,
        trainingId,
        employeeId: ctx.employeeDbId(employeeNumber),
        status: definition.participantStatus,
        score: definition.participantStatus === 'COMPLETED' ? 78 + ((participantIndex * 3) % 20) : null,
        completedAt: definition.participantStatus === 'COMPLETED' ? addDays(TODAY, definition.end) : null,
        feedback: definition.participantStatus === 'COMPLETED' ? 'Materi bermanfaat (dummy).' : null,
      });
    }
  }
  await tx.training.createMany({ data: trainings });
  await tx.trainingParticipant.createMany({ data: participants });
  return { reviews: reviews.length, trainings: trainings.length };
}

async function seedOperations(tx, spec, ctx) {
  const tenantId = ctx.tenantId;
  const assetDefinitions = [
    { code: 'LAPTOP-01', name: 'Laptop Kerja', category: 'LAPTOP', brand: 'Lenovo', model: 'ThinkPad T14', status: 'ASSIGNED', employeeNumber: 6, location: 'HQ', price: 18500000 },
    { code: 'LAPTOP-02', name: 'Laptop Operasional', category: 'LAPTOP', brand: 'ASUS', model: 'ExpertBook', status: 'ASSIGNED', employeeNumber: 9, location: 'Cabang', price: 12500000 },
    { code: 'PHONE-01', name: 'Telepon Kantor', category: 'PHONE', brand: 'Samsung', model: 'Galaxy A54', status: 'ASSIGNED', employeeNumber: 12, location: 'HQ', price: 4800000 },
    { code: 'TOOL-01', name: 'Peralatan Operasional', category: 'TOOL', brand: 'Bosch', model: 'Demo Tool Set', status: 'ASSIGNED', employeeNumber: 15, location: 'Gudang', price: 3200000 },
    { code: 'VEHICLE-01', name: 'Mobil Operasional', category: 'VEHICLE', brand: 'Toyota', model: 'Avanza', status: 'AVAILABLE', employeeNumber: null, location: 'HQ', price: 245000000 },
    { code: 'OTHER-01', name: 'Kartu Akses Kantor', category: 'CARD', brand: 'Internal', model: 'RFID Card', status: 'AVAILABLE', employeeNumber: null, location: 'HQ', price: 75000 },
  ];
  const assets = [];
  const assetAssignments = [];
  for (let index = 0; index < assetDefinitions.length; index += 1) {
    const asset = assetDefinitions[index];
    const assetId = `${tenantId}-asset-${asset.code.toLowerCase()}`;
    assets.push({
      id: assetId,
      tenantId,
      name: asset.name,
      code: `${spec.prefix}-${asset.code}`,
      category: asset.category,
      brand: asset.brand,
      model: asset.model,
      serialNumber: `${spec.prefix}-${asset.code}-DEMO-${pad(index + 1, 3)}`,
      location: asset.location,
      purchaseDate: addDays(TODAY, -180 + index * 7),
      purchasePrice: asset.price,
      warrantyExpiry: addDays(TODAY, 365),
      condition: 'GOOD',
      status: asset.status,
      notes: 'Aset dummy untuk demo inventaris.',
      qrToken: `${spec.prefix.toLowerCase()}-asset-${index + 1}-${tenantId}`,
      usefulLifeMonths: 48,
      residualValue: round(asset.price * 0.05),
      depreciationMethod: 'STRAIGHT_LINE',
      depreciationStartDate: addDays(TODAY, -180 + index * 7),
    });
    if (asset.employeeNumber) {
      assetAssignments.push({
        id: `${assetId}-assignment`,
        assetId,
        employeeId: ctx.employeeDbId(asset.employeeNumber),
        assignedAt: addDays(TODAY, -120 + index),
        notes: 'Penugasan aset dummy.',
      });
    }
  }
  await tx.asset.createMany({ data: assets });
  await tx.assetAssignment.createMany({ data: assetAssignments });

  const expenses = spec.expenses.map((entry, index) => {
    const [employeeNumber, category, title, amount, status, paymentChannel] = entry;
    const employeePosition = spec.positions[(employeeNumber - 1) % spec.positions.length];
    const isApproved = ['APPROVED', 'COMPLETED'].includes(status);
    return {
      id: `${tenantId}-expense-${pad(index + 1, 3)}`,
      tenantId,
      employeeId: ctx.employeeDbId(employeeNumber),
      title,
      description: 'Reimbursement dummy untuk demo expense claim.',
      totalAmount: amount,
      currency: 'IDR',
      status,
      submittedAt: addDays(TODAY, -12 + index),
      approvedBy: isApproved ? ctx.employeeDbId(4) : null,
      approvedAt: isApproved ? addDays(TODAY, -8 + index) : null,
      paidAt: status === 'COMPLETED' ? addDays(TODAY, -5 + index) : null,
      notes: status === 'REJECTED' ? 'Ditolak dalam demo: bukti tidak lengkap.' : null,
      departmentId: ctx.deptId(employeePosition.departmentCode),
      entityId: ctx.hqEntityId,
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: status === 'COMPLETED' ? `DEMO-${spec.prefix}-PAY-${pad(index + 1, 3)}` : null,
      transferToBank: 'BCA',
      depositorName: 'Rekening Karyawan Demo',
      transferDate: status === 'COMPLETED' ? addDays(TODAY, -5 + index) : null,
      paymentChannel,
    };
  });
  await tx.expenseClaim.createMany({ data: expenses });

  const benefitDefinitions = [
    { code: 'BPJS_KES', name: 'BPJS Kesehatan', type: 'INSURANCE', value: 150000, taxable: false },
    { code: 'BPJS_KET', name: 'BPJS Ketenagakerjaan', type: 'INSURANCE', value: 220000, taxable: false },
    { code: 'HEALTH_INS', name: 'Asuransi Kesehatan Swasta', type: 'INSURANCE', value: 275000, taxable: true },
    { code: 'TRANSPORT', name: 'Tunjangan Transport', type: 'ALLOWANCE', value: 750000, taxable: true },
  ];
  await tx.benefit.createMany({
    data: benefitDefinitions.map((benefit) => ({
      id: `${tenantId}-benefit-${benefit.code.toLowerCase()}`,
      tenantId,
      name: benefit.name,
      code: benefit.code,
      type: benefit.type,
      description: `Benefit dummy ${benefit.name}`,
      isTaxable: benefit.taxable,
      value: benefit.value,
      frequency: 'MONTHLY',
      isActive: true,
    })),
  });
  const employeeBenefits = [];
  for (let employeeNumber = 1; employeeNumber <= ctx.employees.length; employeeNumber += 1) {
    const assignedCodes = employeeNumber <= 15 ? ['BPJS_KES', 'BPJS_KET', 'HEALTH_INS'] : ['BPJS_KES', 'BPJS_KET'];
    if (employeeNumber <= 20) assignedCodes.push('TRANSPORT');
    for (const code of assignedCodes) {
      const benefit = benefitDefinitions.find((item) => item.code === code);
      employeeBenefits.push({
        id: `${tenantId}-employee-benefit-${code.toLowerCase()}-${pad(employeeNumber, 3)}`,
        tenantId,
        employeeId: ctx.employeeDbId(employeeNumber),
        benefitId: `${tenantId}-benefit-${code.toLowerCase()}`,
        value: benefit.value,
        effectiveDate: new Date(Date.UTC(YEAR, 0, 1)),
        status: 'ACTIVE',
        notes: 'Enrolment benefit dummy.',
      });
    }
  }
  await tx.employeeBenefit.createMany({ data: employeeBenefits });

  const announcements = [
    { code: 'WELCOME', title: 'Selamat datang di Flexy HRMS', content: 'Workspace demo siap digunakan. Seluruh data adalah data dummy.', type: 'GENERAL', priority: 'NORMAL', offset: -20 },
    { code: 'PAYROLL', title: 'Jadwal Penggajian Bulan Ini', content: 'Proses payroll dilakukan pada tanggal 25 dan slip dibagikan setelahnya (dummy).', type: 'POLICY', priority: 'HIGH', offset: -8 },
    { code: 'K3', title: 'Pemeriksaan Kesehatan dan K3', content: 'Program kesehatan dan keselamatan kerja dibuka untuk seluruh karyawan (dummy).', type: 'EVENT', priority: 'NORMAL', offset: -2 },
  ];
  await tx.announcement.createMany({
    data: announcements.map((announcement) => ({
      id: `${tenantId}-announcement-${announcement.code.toLowerCase()}`,
      tenantId,
      title: announcement.title,
      content: announcement.content,
      type: announcement.type,
      priority: announcement.priority,
      status: 'PUBLISHED',
      targetAudience: 'ALL',
      targetIds: [],
      publishAt: addDays(TODAY, announcement.offset),
      expireAt: addDays(TODAY, 60),
      attachmentUrls: [],
      readReceiptRequired: false,
      allowComments: true,
      createdById: ctx.userId(1),
    })),
  });

  const notificationDefinitions = [
    [1, 'payroll.ready', 'Payroll siap ditinjau', 'Run payroll periode berjalan menunggu persetujuan.'],
    [2, 'leave.pending', 'Pengajuan cuti baru', 'Ada pengajuan cuti yang menunggu persetujuan.'],
    [3, 'expense.approved', 'Reimbursement disetujui', 'Sebuah klaim biaya telah disetujui.'],
    [4, 'review.due', 'Penilaian kinerja', 'Penilaian kinerja semester berjalan perlu dilengkapi.'],
    [5, 'payslip.published', 'Slip gaji tersedia', 'Slip gaji periode sebelumnya telah diterbitkan.'],
    [6, 'announcement.new', 'Pengumuman baru', 'Pengumuman company-wide baru saja dipublikasikan.'],
  ];
  await tx.notification.createMany({
    data: notificationDefinitions.map((entry, index) => {
      const [userNumber, templateKey, title, body] = entry;
      const status = index % 2 === 0 ? 'READ' : 'SENT';
      return {
        id: `${tenantId}-notification-${pad(index + 1, 3)}`,
        tenantId,
        userId: ctx.userId(userNumber),
        channel: 'IN_APP',
        templateKey,
        title,
        body,
        payload: { demo: true, tenantId },
        status,
        readAt: status === 'READ' ? addDays(TODAY, -1) : null,
        sentAt: addDays(TODAY, -1),
      };
    }),
  });
  return { assets: assets.length, expenses: expenses.length, benefits: benefitDefinitions.length, announcements: announcements.length };
}

async function seedBilling(tx, spec, ctx) {
  const tenantId = ctx.tenantId;
  const plan = ctx.plan;
  const monthly = spec.billingCycle === 'MONTHLY';
  const periodStart = monthly
    ? new Date(Date.UTC(YEAR, MONTH, 1))
    : new Date(Date.UTC(YEAR, 0, 1));
  const periodEnd = monthly
    ? new Date(Date.UTC(YEAR, MONTH + 1, 0, 23, 59, 59))
    : new Date(Date.UTC(YEAR, 11, 31, 23, 59, 59));
  const subscriptionId = `${tenantId}-subscription`;
  const subscriptionAmount = Number(monthly ? plan.priceMonthly : plan.priceAnnual);

  await tx.tenantSubscription.create({
    data: {
      id: subscriptionId,
      tenantId,
      planId: plan.id,
      status: 'ACTIVE',
      billingCycle: spec.billingCycle,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      gracePeriodDays: 7,
      lastInvoiceAt: addDays(periodStart, -5),
    },
  });

  const invoiceCount = 3;
  const invoices = [];
  const invoiceItems = [];
  for (let index = 0; index < invoiceCount; index += 1) {
    const monthsBack = invoiceCount - 1 - index;
    const invoiceStart = monthly
      ? new Date(Date.UTC(YEAR, MONTH - monthsBack, 1))
      : new Date(Date.UTC(YEAR - monthsBack, 0, 1));
    const invoiceEnd = monthly
      ? new Date(Date.UTC(YEAR, MONTH - monthsBack + 1, 0, 23, 59, 59))
      : new Date(Date.UTC(YEAR - monthsBack, 11, 31, 23, 59, 59));
    const isCurrent = index === invoiceCount - 1;
    const invoiceId = `${tenantId}-invoice-${pad(index + 1, 2)}`;
    const subtotal = subscriptionAmount;
    const taxRate = 11; // PPN dummy [KEPUTUSAN BISNIS]
    const taxAmount = round(subtotal * (taxRate / 100));
    const total = subtotal + taxAmount;
    invoices.push({
      id: invoiceId,
      tenantId,
      subscriptionId,
      number: `INV/DEMO-${spec.prefix}/${invoiceStart.getUTCFullYear()}/${pad(index + 1, 3)}`,
      amount: total,
      subtotal,
      taxRate,
      taxAmount,
      currency: 'IDR',
      notes: 'Invoice dummy untuk demo billing. Nominal bukan harga komersial final.',
      periodStart: invoiceStart,
      periodEnd: invoiceEnd,
      status: isCurrent ? 'OPEN' : 'PAID',
      dueAt: addDays(invoiceStart, 14),
      paidAt: isCurrent ? null : addDays(invoiceStart, 9),
      paymentRef: isCurrent ? null : `DEMO-PAY-${spec.prefix}-${pad(index + 1, 3)}`,
    });
    invoiceItems.push({
      id: `${invoiceId}-item-1`,
      invoiceId,
      description: `Langganan paket ${plan.name} (${spec.billingCycle}) - data dummy`,
      quantity: 1,
      unitPrice: subtotal,
      amount: subtotal,
    });
  }
  await tx.invoice.createMany({ data: invoices });
  await tx.invoiceItem.createMany({ data: invoiceItems });

  const snapshots = [];
  for (let index = 2; index >= 0; index -= 1) {
    const snapshotDate = new Date(Date.UTC(YEAR, MONTH - index, 1));
    snapshots.push({
      id: `${tenantId}-usage-${dateKey(snapshotDate)}`,
      tenantId,
      date: snapshotDate,
      activeEmployees: Math.max(1, spec.employeeCount - index),
      storageMb: 96.5 + (2 - index) * 18.25,
    });
  }
  await tx.tenantUsageSnapshot.createMany({ data: snapshots });

  await tx.tenantBranding.create({
    data: {
      id: `${tenantId}-branding`,
      tenantId,
      primaryColor: spec.brand[0],
      secondaryColor: spec.brand[1],
      logoUrl: null,
      faviconUrl: null,
    },
  });

  const featureMap = [
    ['PAYROLL', 'payroll', 'payroll'],
    ['ATTENDANCE', 'attendance', 'attendance'],
    ['RECRUITMENT', 'recruitment', 'recruitment'],
    ['ANALYTICS', 'analytics', 'analytics'],
    ['API_ACCESS', 'apiAccess', 'integration'],
    ['OVERTIME_RETROACTIVE', 'attendance', false],
  ];
  await tx.featureFlag.createMany({
    data: featureMap.map(([feature, moduleName, flag]) => ({
      id: `${tenantId}-flag-${feature.toLowerCase()}`,
      tenantId,
      module: moduleName,
      feature,
      enabled: typeof flag === 'boolean' ? flag : Boolean(plan.features && plan.features[flag]),
    })),
  });

  const effectiveDate = new Date(Date.UTC(YEAR, 0, 1));
  await tx.taxConfig.createMany({
    data: [
      { id: `${tenantId}-tax-ter`, tenantId, taxMethod: 'TER', ptkp: 54000000, terCategory: 'A', effectiveDate, status: 'ACTIVE' },
      { id: `${tenantId}-tax-progressive`, tenantId, taxMethod: 'PROGRESSIVE', ptkp: 54000000, terCategory: null, effectiveDate, status: 'ACTIVE' },
    ],
  });
  await tx.bpjsConfig.createMany({
    data: [
      {
        id: `${tenantId}-bpjs-kes`, tenantId, type: 'KES',
        kesEmployerRate: 0.04, kesEmployeeRate: 0.01,
        jkmRate: 0.003, jkkRate: 0.0024, jhtEmployerRate: 0.04, jhtEmployeeRate: 0.02,
        pensionEmployerRate: 0.02, pensionEmployeeRate: 0.01,
        maxWageLimit: 12000000, effectiveDate, status: 'ACTIVE',
      },
      {
        id: `${tenantId}-bpjs-ket`, tenantId, type: 'KET',
        kesEmployerRate: null, kesEmployeeRate: null,
        jkmRate: 0.003, jkkRate: 0.0054, jhtEmployerRate: 0.037, jhtEmployeeRate: 0.02,
        pensionEmployerRate: 0.02, pensionEmployeeRate: 0.01,
        maxWageLimit: 15000000, effectiveDate, status: 'ACTIVE',
      },
    ],
  });

  return { invoices: invoices.length, subscriptions: 1, featureFlags: featureMap.length };
}

async function main() {
  const startedAt = Date.now();
  console.log('');
  console.log('=== SEED DEMO TENANTS ===');
  console.log(`Database : ${dbUrl.hostname}:${dbUrl.port}/${dbUrl.pathname.replace(/^\//, '')}`);
  console.log(`Tenants  : ${DEMO_TENANT_IDS.join(', ')}`);
  console.log('Mode     : hapus & buat ulang HANYA 3 tenant demo (tenant lain tidak disentuh)');
  console.log('');

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const permissions = await prisma.permission.findMany({
    select: { id: true, module: true, action: true },
  });
  if (permissions.length === 0) {
    throw new Error('Tabel Permission kosong. Jalankan seed dasar (npm run db:seed) terlebih dahulu.');
  }

  const summary = [];
  await prisma.$transaction(
    async (tx) => {
      const plans = await ensurePlans(tx);
      await cleanupDemoTenants(tx);
      for (const spec of TENANT_SPECS) {
        const plan = plans[spec.planCode];
        if (!plan) throw new Error(`Plan ${spec.planCode} tidak tersedia.`);
        const ctx = await seedTenant(tx, spec, plan, permissions, passwordHash);
        const leave = await seedLeaveAndAttendance(tx, spec, ctx);
        const loanData = await seedLoans(tx, spec, ctx);
        const payroll = await seedPayroll(tx, spec, ctx, loanData);
        const recruitment = await seedRecruitment(tx, spec, ctx);
        const performance = await seedPerformanceAndTraining(tx, spec, ctx);
        const operations = await seedOperations(tx, spec, ctx);
        const billing = await seedBilling(tx, spec, ctx);
        summary.push({ spec, ctx, leave, payroll, recruitment, performance, operations, billing });
      }
    },
    { timeout: 300000, maxWait: 60000 },
  );

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`Selesai dalam ${elapsed} detik.`);
  console.log('');
  for (const item of summary) {
    const { spec, ctx } = item;
    console.log(`--- ${spec.name} (${spec.id}) ---`);
    console.log(`  Domain        : ${spec.domain}`);
    console.log(`  Paket         : ${spec.package} / ${spec.billingCycle}`);
    console.log(`  Karyawan      : ${ctx.employees.length}`);
    console.log(`  Departemen    : ${spec.departments.length}`);
    console.log(`  Posisi        : ${spec.positions.length}`);
    console.log(`  Role          : ${ROLES.length}`);
    console.log(`  Absensi       : ${item.leave.attendanceCount} baris`);
    console.log(`  Cuti          : ${item.leave.leaveRequests.length} pengajuan`);
    console.log(`  Payroll       : ${item.payroll.payrollRuns} run, ${item.payroll.payslips} slip`);
    console.log(`  Rekrutmen     : ${item.recruitment.jobPostings} lowongan, ${item.recruitment.applications} lamaran`);
    console.log(`  Kinerja       : ${item.performance.reviews} review, ${item.performance.trainings} training`);
    console.log(`  Aset/Benefit  : ${item.operations.assets} aset, ${item.operations.benefits} benefit`);
    console.log(`  Tagihan       : ${item.billing.invoices} invoice`);
    console.log('  Akun demo (password semua: ' + PASSWORD + '):');
    for (let number = 1; number <= Math.min(5, ctx.employees.length); number += 1) {
      const roleKey = number === 1 ? 'Admin' : number === 2 ? 'HR Manager' : number === 3 ? 'Finance Manager' : number === 4 ? 'Manager' : 'Employee';
      console.log(`    - ${ctx.users[number - 1].email}  (${roleKey})`);
    }
    console.log('');
  }
  console.log('PERINGATAN: seluruh data di atas adalah DATA DUMMY untuk demo.');
  console.log('Harga paket, nominal gaji, tarif pajak/BPJS, dan nomor invoice adalah');
  console.log('nilai contoh [KEPUTUSAN BISNIS] — bukan harga/kompensasi final.');
  console.log('');
}

main()
  .catch((error) => {
    console.error('');
    console.error('SEED DEMO GAGAL:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
