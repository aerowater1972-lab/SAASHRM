-- I-16: Konsistensi data lintas modul (rekonsiliasi)
-- Jalankan skrip ini secara berkala untuk verifikasi invariant data

-- 1. Jumlah karyawan aktif konsisten antar modul
SELECT 
  (SELECT COUNT(*) FROM "Employee" WHERE status = 'ACTIVE' AND "deletedAt" IS NULL) as employee_count,
  (SELECT COUNT(*) FROM "Organization" WHERE status = 'ACTIVE') as org_count;

-- 2. Total payslip = total payroll items
SELECT 
  (SELECT COUNT(*) FROM "PayrollRunItem") as payroll_item_count,
  (SELECT COUNT(*) FROM "Payslip") as payslip_count;

-- 3. Saldo cuti = akrual - pemakaian
SELECT lb."employeeId", lb.accrued, lb.used, lb.balance,
       (lb.accrued - lb.used) as calculated_balance
FROM "LeaveBalance" lb
WHERE lb.balance != (lb.accrued - lb.used);

-- 4. Tidak ada karyawan aktif tanpa user/role
SELECT e.id, e."fullName", e.email
FROM "Employee" e
LEFT JOIN "User" u ON u."employeeId" = e.id
WHERE e.status = 'ACTIVE' AND e."deletedAt" IS NULL
  AND u.id IS NULL;

-- 5. Tidak ada payroll untuk karyawan nonaktif
SELECT pri.id, pri."employeeId", e.status
FROM "PayrollRunItem" pri
JOIN "Employee" e ON e.id = pri."employeeId"
WHERE e.status = 'INACTIVE';

-- 6. Tidak ada absensi di luar masa kerja
SELECT ar.id, ar."employeeId", ar.date, e."startDate", e."endDate"
FROM "AttendanceRecord" ar
JOIN "Employee" e ON e.id = ar."employeeId"
WHERE ar.date < e."startDate" OR (e."endDate" IS NOT NULL AND ar.date > e."endDate");

-- 7. Tidak ada FK yatim (orphan records)
SELECT e.id, e."tenantId"
FROM "Employee" e
LEFT JOIN "Tenant" t ON t.id = e."tenantId"
WHERE t.id IS NULL;

-- 8. Total outstanding loan = sum of remaining installments
SELECT l.id, l."remainingBalance" as loan_balance,
       SUM(li.amount) as installment_sum
FROM "Loan" l
JOIN "LoanInstallment" li ON li."loanId" = l.id
WHERE li.status = 'PENDING'
GROUP BY l.id, l."remainingBalance"
HAVING l."remainingBalance" != SUM(li.amount);