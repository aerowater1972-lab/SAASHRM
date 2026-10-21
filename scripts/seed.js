const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

// Prisma Client (plain node script) tidak memuat .env otomatis.
// Muat manual bila DATABASE_URL belum ada di environment.
if (!process.env.DATABASE_URL) {
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      const value = m[2].trim().replace(/^["']|["']$/g, '');
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    }
  }
}

async function main() {
  console.log('Seeding Flexy HRMS...\n');

  const tenantId = 'default';
  const adminPassword = await bcrypt.hash('admin123', 12);

  // ── 1. TENANT ──
  console.log('1/9  Tenant...');
  await prisma.tenant.upsert({
    where: { id: tenantId },
    update: {},
    create: {
      id: tenantId,
      name: 'PT Flexy Indonesia',
      domain: 'flexy.local',
      package: 'ENTERPRISE',
      status: 'ACTIVE',
      settings: { timezone: 'Asia/Jakarta', currency: 'IDR', dateFormat: 'DD/MM/YYYY' },
    },
  });

  // ── 1.b. TENANT ENTITY ──
  // Align TenantEntity.id with the Tenant id so that Employee.tenantId (FK → TenantEntity)
  // matches the tenant id carried by users/auth. For single-entity tenants this keeps
  // User and Employee in the same tenant scope.
  const entity = await prisma.tenantEntity.upsert({
    where: { tenantId_code: { tenantId, code: 'HQ' } },
    update: {},
    create: { id: tenantId, tenantId, name: 'Head Office', code: 'HQ', timezone: 'Asia/Jakarta' },
  });
  const entityId = entity.id;

  // ── 2. ROLES & PERMISSIONS ──
  console.log('2/9  Roles & Permissions...');
  // Permission strings MUST match the @Permissions(...) decorators used in controllers,
  // because PermissionGuard reconstructs `${module}:${action}` and compares it against the
  // permission strings embedded in the JWT. We split on the LAST colon so strings like
  // 'admin:audit:read' become module='admin:audit', action='read'.
  //
  // Single source of truth: packages/database/seed.ts `permissionStrings`.
  // Reading it here (instead of duplicating the list) prevents catalog drift
  // where controllers require permissions that no seed ever creates.
  const seedTsPath = path.join(__dirname, '..', 'packages', 'database', 'seed.ts');
  const seedTs = fs.readFileSync(seedTsPath, 'utf8');
  const permBlock = seedTs.match(/const permissionStrings = \[([\s\S]*?)\];/);
  if (!permBlock) throw new Error(`permissionStrings not found in ${seedTsPath}`);
  const permissionStrings = [...permBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  console.log(`   (${permissionStrings.length} permission strings loaded from packages/database/seed.ts)`);

  for (const perm of permissionStrings) {
    const idx = perm.lastIndexOf(':');
    const m = perm.slice(0, idx);
    const a = perm.slice(idx + 1);
    await prisma.permission.upsert({
      where: { module_action: { module: m, action: a } },
      update: {},
      create: { module: m, action: a, description: perm },
    });
  }

  const roles = [
    { id: 'role-superadmin', name: 'Super Admin', description: 'Full system access', isSystem: true },
    { id: 'role-hr-manager',  name: 'HR Manager',  description: 'HR module management', isSystem: false },
    { id: 'role-hr-staff',    name: 'HR Staff',    description: 'HR operational tasks', isSystem: false },
    { id: 'role-employee',    name: 'Employee',    description: 'Self-service access only', isSystem: false },
    { id: 'role-finance',     name: 'Finance',     description: 'Payroll & expense access', isSystem: false },
    { id: 'role-platform-owner', name: 'Platform Owner', description: 'Super admin platform: billing, paket, langganan, invoice', isSystem: true },
    { id: 'role-platform-billing', name: 'Platform Billing Admin', description: 'Kelola paket, langganan, invoice & penagihan platform', isSystem: true },
    { id: 'role-platform-support', name: 'Platform Support Admin', description: 'Kelola tiket dukungan & incident platform', isSystem: true },
    { id: 'role-platform-ops', name: 'Platform Ops Admin', description: 'Pemantauan health, incident & audit log platform', isSystem: true },
  ];

  for (const r of roles) {
    await prisma.role.upsert({
      where: { id: r.id },
      update: {},
      create: { ...r, tenantId },
    });
  }

  const allPerms = await prisma.permission.findMany();
  const tenantRoleIds = ['role-superadmin', 'role-hr-manager', 'role-hr-staff', 'role-finance'];
  const controlPlaneModules = ['admin:tenant', 'admin:entity'];

  // Platform role scopes (least privilege per fungsi operasional).
  const platformRolePermissions = {
    'role-platform-owner': () => true, // semua platform:*
    'role-platform-billing': (m, a) =>
      ['platform:billing', 'platform:invoice', 'platform:subscription', 'platform:plan'].includes(m) ||
      (m === 'platform:usage' && a === 'read'),
    'role-platform-support': (m, a) =>
      m === 'platform:support' || m === 'platform:incident',
    'role-platform-ops': (m, a) =>
      m === 'platform:health' || m === 'platform:incident' || m === 'platform:access-log',
  };

  for (const role of roles) {
    for (const p of allPerms) {
      // Employee: module inti ESS + klaim reimbursement (create/read/update) +
      // pengajuan & baca permintaan aset (create/read; approve/delete/transfer/disposal
      // tetap hanya HR/Finance/Super Admin).
      const employeeAllowed =
        ['ess', 'employee'].includes(p.module) ||
        (p.module === 'expense-claims' && ['create', 'read', 'update'].includes(p.action)) ||
        (p.module === 'assets:request' && ['create', 'read'].includes(p.action));
      const isPlatform = p.module.startsWith('platform');
      const isControlPlane = controlPlaneModules.includes(p.module);
      const module = p.module;
      const action = p.action;

      // Platform Owner: hanya permission platform:* (billing & super admin platform).
      const platformOwnerAllowed = isPlatform;
      // Platform scoped roles: hanya permission dalam cakupan tanggung jawabnya.
      const platformScopedAllowed = platformRolePermissions[role.id]
        ? platformRolePermissions[role.id](module, action)
        : false;
      // Tenant-scoped roles must never receive platform or cross-tenant control-plane access.
      const tenantRoleBlocked = tenantRoleIds.includes(role.id) && (isPlatform || isControlPlane);
      const skip =
        (role.id === 'role-employee' && !employeeAllowed) ||
        (role.id === 'role-platform-owner' && !platformOwnerAllowed) ||
        (role.id.startsWith('role-platform-') && role.id !== 'role-platform-owner' && !isPlatform) ||
        (role.id.startsWith('role-platform-') && role.id !== 'role-platform-owner' && !platformScopedAllowed) ||
        tenantRoleBlocked;
      if (skip) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } },
        update: {},
        create: { roleId: role.id, permissionId: p.id },
      });
    }
  }

  // Remove legacy control-plane grants from tenant roles and any non-platform
  // grants from the platform owner. This keeps seeded roles idempotent.
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: { in: tenantRoleIds },
      permission: {
        OR: [
          { module: { startsWith: 'platform' } },
          { module: { in: controlPlaneModules } },
        ],
      },
    },
  });
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: 'role-platform-owner',
      permission: { module: { not: { startsWith: 'platform' } } },
    },
  });

  // Hapus izin di luar cakupan untuk role platform terpisah (idempotent).
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: 'role-platform-billing',
      permission: {
        NOT: {
          module: {
            in: ['platform:billing', 'platform:invoice', 'platform:subscription', 'platform:plan'],
          },
        },
      },
    },
  });
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: 'role-platform-billing',
      permission: { module: 'platform:usage', action: { not: 'read' } },
    },
  });
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: 'role-platform-support',
      permission: {
        NOT: { module: { in: ['platform:support', 'platform:incident'] } },
      },
    },
  });
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: 'role-platform-ops',
      permission: {
        NOT: { module: { in: ['platform:health', 'platform:incident', 'platform:access-log'] } },
      },
    },
  });

  // ── 2.b. DEFAULT SUBSCRIPTION PLANS ──
  // Paket default supaya platform owner bisa langsung menaikkan tenant
  // tanpa harus membuat paket dari nol.
  console.log('2b/9 Subscription Plans...');
  const defaultPlans = [
    {
      code: 'STANDARD', name: 'Standard',
      priceMonthly: 750000, priceAnnual: 7500000,
      maxEmployees: 50, maxStorageMb: 5120,
      features: { payroll: true, attendance: true, recruitment: false, analytics: false, apiAccess: false },
    },
    {
      code: 'PROFESSIONAL', name: 'Professional',
      priceMonthly: 1500000, priceAnnual: 15000000,
      maxEmployees: 200, maxStorageMb: 25600,
      features: { payroll: true, attendance: true, recruitment: true, analytics: true, apiAccess: false },
    },
    {
      code: 'ENTERPRISE', name: 'Enterprise',
      priceMonthly: 3500000, priceAnnual: 35000000,
      maxEmployees: 0, maxStorageMb: 0,
      features: { payroll: true, attendance: true, recruitment: true, analytics: true, apiAccess: true },
    },
  ];
  for (const plan of defaultPlans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        priceMonthly: plan.priceMonthly,
        priceAnnual: plan.priceAnnual,
        maxEmployees: plan.maxEmployees,
        maxStorageMb: plan.maxStorageMb,
        features: plan.features,
      },
      create: plan,
    });
  }

  // Default tenant: aktifkan langganan ENTERPRISE agar fitur enforcement bisa diuji.
  const enterprisePlan = await prisma.subscriptionPlan.findUnique({
    where: { code: 'ENTERPRISE' },
  });
  if (enterprisePlan) {
    await prisma.tenantSubscription.upsert({
      where: { id: 'sub-default' },
      update: {
        planId: enterprisePlan.id,
        status: 'ACTIVE',
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      create: {
        id: 'sub-default',
        tenantId: 'default',
        planId: enterprisePlan.id,
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // ── 3. ADMIN USER ──
  console.log('3/9  Admin User...');
  await prisma.user.upsert({
    where: { id: 'user-1' },
    update: { passwordHash: adminPassword, isPlatformAdmin: true },
    create: {
      id: 'user-1',
      tenantId,
      email: 'admin@flexy.local',
      passwordHash: adminPassword,
      fullName: 'Administrator',
      status: 'ACTIVE',
      isPlatformAdmin: true,
    },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: 'user-1', roleId: 'role-superadmin' } },
    update: {},
    create: { userId: 'user-1', roleId: 'role-superadmin' },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: 'user-1', roleId: 'role-platform-owner' } },
    update: {},
    create: { userId: 'user-1', roleId: 'role-platform-owner' },
  });

  // ── 4. ORGANIZATION / DEPARTMENTS / GRADES / POSITIONS ──
  console.log('4/9  Organization Structure...');
  const org = await prisma.organization.upsert({
    where: { code: 'FLEXY-HQ' },
    update: {},
    create: { tenantId, name: 'PT Flexy Indonesia HQ', code: 'FLEXY-HQ', level: 0, status: 'ACTIVE' },
  });

  const deptData = [
    { code: 'DEPT-HR',     name: 'Human Resources',  level: 1 },
    { code: 'DEPT-FIN',    name: 'Finance',          level: 1 },
    { code: 'DEPT-IT',     name: 'Information Technology', level: 1 },
    { code: 'DEPT-MKT',    name: 'Marketing',        level: 1 },
    { code: 'DEPT-OPS',    name: 'Operations',       level: 1 },
    { code: 'DEPT-SALES',  name: 'Sales',            level: 1 },
  ];

  const deptIds = {};
  for (const d of deptData) {
    const dept = await prisma.department.upsert({
      where: { tenantId_code: { tenantId, code: d.code } },
      update: {},
      create: { tenantId, organizationId: org.id, ...d },
    });
    deptIds[d.code] = dept.id;
  }

  const gradeData = [
    { code: 'GRD-1', name: 'Staff',       level: 1 },
    { code: 'GRD-2', name: 'Senior Staff', level: 2 },
    { code: 'GRD-3', name: 'Supervisor',  level: 3 },
    { code: 'GRD-4', name: 'Manager',     level: 4 },
    { code: 'GRD-5', name: 'Director',    level: 5 },
  ];

  for (const g of gradeData) {
    await prisma.grade.upsert({
      where: { tenantId_code: { tenantId, code: g.code } },
      update: {},
      create: { tenantId, ...g },
    });
  }

  const positionData = [
    { code: 'POS-HR-MGR',  name: 'HR Manager',        dept: 'DEPT-HR',  grade: 'GRD-4' },
    { code: 'POS-HR-STF',  name: 'HR Staff',          dept: 'DEPT-HR',  grade: 'GRD-1' },
    { code: 'POS-FIN-MGR', name: 'Finance Manager',   dept: 'DEPT-FIN', grade: 'GRD-4' },
    { code: 'POS-IT-DEV',  name: 'Software Developer', dept: 'DEPT-IT',  grade: 'GRD-2' },
    { code: 'POS-MKT-SPV', name: 'Marketing Supervisor', dept: 'DEPT-MKT', grade: 'GRD-3' },
    { code: 'POS-OPS-STF', name: 'Operations Staff',  dept: 'DEPT-OPS', grade: 'GRD-1' },
  ];

  for (const p of positionData) {
    await prisma.position.upsert({
      where: { tenantId_code: { tenantId, code: p.code } },
      update: {},
      create: { tenantId, departmentId: deptIds[p.dept], name: p.name, code: p.code },
    });
  }

  // ── 5. EMPLOYEES ──
  console.log('5/9  Employees...');

  // Default HQ work location for geofence (BR-01)
  const workLocation = await prisma.workLocation.upsert({
    where: { id: 'wl-hq' },
    update: {},
    create: {
      id: 'wl-hq',
      tenantId: entityId,
      name: 'Flexy HQ (Jakarta)',
      latitude: -6.2088,
      longitude: 106.8456,
      radiusMeters: 200,
      isFlexible: false,
    },
  });
  const workLocationId = workLocation.id;

  const empData = [
    { empId: 'EMP-001', fullName: 'Budi Santoso',    email: 'budi@flexy.local',   dept: 'DEPT-HR',  pos: 'POS-HR-MGR',  grade: 'GRD-4', type: 'PERMANENT' },
    { empId: 'EMP-002', fullName: 'Siti Rahmawati',  email: 'siti@flexy.local',   dept: 'DEPT-HR',  pos: 'POS-HR-STF',  grade: 'GRD-1', type: 'PERMANENT' },
    { empId: 'EMP-003', fullName: 'Ahmad Hidayat',   email: 'ahmad@flexy.local',  dept: 'DEPT-FIN', pos: 'POS-FIN-MGR', grade: 'GRD-4', type: 'PERMANENT' },
    { empId: 'EMP-004', fullName: 'Dewi Lestari',    email: 'dewi@flexy.local',  dept: 'DEPT-IT',  pos: 'POS-IT-DEV',  grade: 'GRD-2', type: 'CONTRACT' },
    { empId: 'EMP-005', fullName: 'Rudi Hermawan',   email: 'rudi@flexy.local',  dept: 'DEPT-MKT', pos: 'POS-MKT-SPV', grade: 'GRD-3', type: 'PERMANENT' },
  ];

  for (const e of empData) {
    const emp = await prisma.employee.upsert({
      where: { tenantId_employeeId: { tenantId: entityId, employeeId: e.empId } },
      update: {},
      create: {
        tenantId: entityId,
        employeeId: e.empId,
        fullName: e.fullName,
        email: e.email,
        status: 'ACTIVE',
        startDate: new Date('2024-01-01'),
        workLocationId,
      },
    });

    const pos = await prisma.position.findUnique({ where: { tenantId_code: { tenantId, code: e.pos } } });
    const grade = await prisma.grade.findUnique({ where: { tenantId_code: { tenantId, code: e.grade } } });

    const salaryMap = { 'GRD-4': 15000000, 'GRD-1': 5000000, 'GRD-3': 10000000, 'GRD-2': 7000000 };
    const existing = await prisma.employment.findFirst({ where: { employeeId: emp.id, isActive: true } });
    if (!existing) {
      await prisma.employment.create({
        data: {
          employeeId: emp.id,
          positionId: pos.id,
          departmentId: deptIds[e.dept],
          gradeId: grade.id,
          type: e.type,
          startDate: new Date('2024-01-01'),
          isActive: true,
          salary: salaryMap[e.grade] || 5000000,
          salaryCurrency: 'IDR',
        },
      });
    }

    // Link employee to user
    const user = await prisma.user.findFirst({ where: { email: e.email } });
    if (user && !user.employeeId) {
      await prisma.user.update({ where: { id: user.id }, data: { employeeId: emp.id } });
    }

    // Create user for each employee
    const empPassword = await bcrypt.hash('password123', 12);
    await prisma.user.upsert({
      where: { tenantId_email: { tenantId, email: e.email } },
      update: { employeeId: emp.id },
      create: {
        tenantId,
        email: e.email,
        passwordHash: empPassword,
        fullName: e.fullName,
        employeeId: emp.id,
        status: 'ACTIVE',
      },
    });
  }

  // Link admin to an employee record so admin can submit expense claims etc.
  const adminEmp = await prisma.employee.upsert({
    where: { tenantId_employeeId: { tenantId: entityId, employeeId: 'EMP-ADMIN' } },
    update: {},
    create: {
      tenantId: entityId,
      employeeId: 'EMP-ADMIN',
      fullName: 'Administrator',
      email: 'admin@flexy.local',
      status: 'ACTIVE',
      startDate: new Date('2024-01-01'),
      workLocationId,
    },
  });
  const adminUser = await prisma.user.findUnique({ where: { id: 'user-1' } });
  if (adminUser && !adminUser.employeeId) {
    await prisma.user.update({ where: { id: 'user-1' }, data: { employeeId: adminEmp.id } });
  }

  // ── 6. SHIFTS ──
  console.log('6/9  Shifts...');
  const shifts = [
    { code: 'SHIFT-MORNING', name: 'Morning Shift',  start: '08:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00' },
    { code: 'SHIFT-NIGHT',   name: 'Night Shift',     start: '20:00', end: '05:00', breakStart: '00:00', breakEnd: '01:00', night: true },
    { code: 'SHIFT-FLEX',    name: 'Flexible',        start: '07:00', end: '16:00', breakStart: '12:00', breakEnd: '13:00' },
  ];

  for (const s of shifts) {
    const existing = await prisma.shift.findFirst({ where: { tenantId, code: s.code } });
    if (!existing) {
      await prisma.shift.create({
        data: {
          tenantId,
          name: s.name,
          code: s.code,
          startTime: s.start,
          endTime: s.end,
          breakStart: s.breakStart,
          breakEnd: s.breakEnd,
          isNightShift: s.night || false,
          gracePeriodMinutes: 15,
          lateThresholdMinutes: 30,
        },
      });
    }
  }

  // ── 7. LEAVE TYPES ──
  console.log('7/9  Leave Types...');
  const leaveTypes = [
    { code: 'LV-ANNUAL',  name: 'Annual Leave',  isPaid: true,  maxConsecutive: 14, carryForward: 5 },
    { code: 'LV-SICK',    name: 'Sick Leave',     isPaid: true,  maxConsecutive: 30, carryForward: 0 },
    { code: 'LV-MATERNITY', name: 'Maternity Leave', isPaid: true, maxConsecutive: 90, carryForward: 0, gender: 'FEMALE' },
    { code: 'LV-PERMIT',  name: 'Permission',     isPaid: false, maxConsecutive: 3,  carryForward: 0 },
    { code: 'LV-MARRIAGE', name: 'Marriage Leave', isPaid: true, maxConsecutive: 3,  carryForward: 0 },
  ];

  for (const l of leaveTypes) {
    const existing = await prisma.leaveType.findFirst({ where: { tenantId, code: l.code } });
    if (!existing) {
      await prisma.leaveType.create({
        data: {
          tenantId,
          name: l.name,
          code: l.code,
          isPaid: l.isPaid,
          maxConsecutiveDays: l.maxConsecutive,
          carryForwardLimit: l.carryForward,
          genderRestriction: l.gender || null,
          isActive: true,
        },
      });
    }
  }

  // ── 8. PAYROLL COMPONENTS & BPJS / TAX ──
  console.log('8/9  Payroll Components & BPJS/Tax...');
  const components = [
    { code: 'BASIC',     name: 'Basic Salary',         type: 'ALLOWANCE', cat: 'FIXED',   taxable: true,  prorated: true },
    { code: 'TUNJ-MAKAN', name: 'Meal Allowance',       type: 'ALLOWANCE', cat: 'FIXED',   taxable: false, prorated: true },
    { code: 'TUNJ-TRANS', name: 'Transport Allowance',  type: 'ALLOWANCE', cat: 'FIXED',   taxable: false, prorated: true },
    { code: 'TUNJ-JABATAN', name: 'Position Allowance', type: 'ALLOWANCE', cat: 'FIXED',   taxable: true,  prorated: true },
    { code: 'LEMBUR',    name: 'Overtime Pay',          type: 'OVERTIME',  cat: 'VARIABLE', taxable: true,  prorated: false },
    { code: 'BPJS-KES',  name: 'BPJS Kesehatan',       type: 'BPJS_KES',  cat: 'FIXED',   taxable: false, prorated: true },
    { code: 'BPJS-KET',  name: 'BPJS Ketenagakerjaan',  type: 'BPJS_KET',  cat: 'FIXED',   taxable: false, prorated: true },
    { code: 'PPH21',     name: 'PPh 21 Income Tax',     type: 'PPH21',     cat: 'FIXED',   taxable: false, prorated: true },
    { code: 'PINJAMAN',  name: 'Loan Deduction',        type: 'LOAN',      cat: 'FIXED',   taxable: false, prorated: false },
    { code: 'THR',       name: 'THR (Holiday Bonus)',   type: 'THR',       cat: 'ONE_TIME', taxable: true, prorated: false },
    { code: 'BONUS',     name: 'Performance Bonus',     type: 'BONUS',     cat: 'ONE_TIME', taxable: true, prorated: false },
  ];

  for (const c of components) {
    const existing = await prisma.payrollComponent.findFirst({ where: { tenantId, code: c.code } });
    if (!existing) {
      await prisma.payrollComponent.create({
        data: {
          tenantId,
          name: c.name,
          code: c.code,
          type: c.type,
          category: c.cat,
          isTaxable: c.taxable,
          isProrated: c.prorated,
          isActive: true,
        },
      });
    }
  }

  await prisma.bpjsConfig.upsert({
    where: { tenantId_type_effectiveDate: { tenantId, type: 'KES', effectiveDate: new Date('2024-01-01') } },
    update: {},
    create: {
      tenantId, type: 'KES',
      jkmRate: 0.003, jkkRate: 0.0024, jhtEmployerRate: 0.04, jhtEmployeeRate: 0.02,
      pensionEmployerRate: 0.02, pensionEmployeeRate: 0.01,
      maxWageLimit: 12000000, effectiveDate: new Date('2024-01-01'),
    },
  });

  await prisma.bpjsConfig.upsert({
    where: { tenantId_type_effectiveDate: { tenantId, type: 'KET', effectiveDate: new Date('2024-01-01') } },
    update: {},
    create: {
      tenantId, type: 'KET',
      jkmRate: 0.003, jkkRate: 0.0054, jhtEmployerRate: 0.037, jhtEmployeeRate: 0.02,
      pensionEmployerRate: 0.02, pensionEmployeeRate: 0.01,
      maxWageLimit: 15000000, effectiveDate: new Date('2024-01-01'),
    },
  });

  await prisma.taxConfig.upsert({
    where: { tenantId_taxMethod_effectiveDate: { tenantId, taxMethod: 'TER', effectiveDate: new Date('2024-01-01') } },
    update: {},
    create: {
      tenantId, taxMethod: 'TER', ptkp: 54000000, terCategory: 'A', effectiveDate: new Date('2024-01-01'),
    },
  });

  // ── 9. LEAVE BALANCES ──
  console.log('9/9  Leave Balances...');
  const employees = await prisma.employee.findMany({ where: { tenantId } });
  const leaveTypeList = await prisma.leaveType.findMany();
  for (const emp of employees) {
    for (const lt of leaveTypeList) {
      const entitled = lt.code === 'LV-ANNUAL' ? 12 : lt.code === 'LV-SICK' ? 14 : lt.code === 'LV-PERMIT' ? 5 : 0;
      if (entitled > 0) {
        await prisma.leaveBalance.upsert({
          where: { employeeId_leaveTypeId_year: { employeeId: emp.id, leaveTypeId: lt.id, year: 2026 } },
          update: {},
          create: {
            tenantId, employeeId: emp.id, leaveTypeId: lt.id, year: 2026,
            totalEntitled: entitled, totalUsed: 0, totalPending: 0, carryForward: 0,
          },
        });
      }
    }
  }

  // Also create leave balances for the admin employee (tenantId = entityId, not 'default')
  const adminEmployee = await prisma.employee.findFirst({ where: { email: 'admin@flexy.local' } });
  if (adminEmployee) {
    for (const lt of leaveTypeList) {
      const entitled = lt.code === 'LV-ANNUAL' ? 12 : lt.code === 'LV-SICK' ? 14 : lt.code === 'LV-PERMIT' ? 5 : 0;
      if (entitled > 0) {
        await prisma.leaveBalance.upsert({
          where: { employeeId_leaveTypeId_year: { employeeId: adminEmployee.id, leaveTypeId: lt.id, year: 2026 } },
          update: {},
          create: {
            tenantId: adminEmployee.tenantId, employeeId: adminEmployee.id, leaveTypeId: lt.id, year: 2026,
            totalEntitled: entitled, totalUsed: 0, totalPending: 0, carryForward: 0,
          },
        });
      }
    }
  }

  // ── 10. FEATURE FLAGS ──
  console.log('10/10  Feature Flags...');
  await prisma.featureFlag.upsert({
    where: { tenantId_feature: { tenantId, feature: 'OVERTIME_RETROACTIVE' } },
    update: {},
    create: {
      tenantId,
      module: 'attendance',
      feature: 'OVERTIME_RETROACTIVE',
      enabled: false, // FR-20: retroactive overtime OFF by default (BR-10)
    },
  });

  console.log('\n✓ Seed completed successfully!');
  console.log('  Admin login: admin@flexy.local / admin123');
  console.log('  Employee login: budi@flexy.local / password123');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
