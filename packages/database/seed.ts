import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Flexy HRMS database...');

  // 1. Create Default Tenant
  const tenant = await prisma.tenant.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      name: 'Default Company',
      domain: 'default.flexy-hrms.local',
      package: 'STANDARD',
      status: 'ACTIVE',
      settings: {
        timezone: 'Asia/Jakarta',
        currency: 'IDR',
        dateFormat: 'DD/MM/YYYY',
        language: 'id',
      },
    },
  });
  console.log(`Tenant created: ${tenant.name}`);

  // 2. Create Default Entity (find-or-create by tenant+code agar idempotent
  //    walau DB sudah berisi entity lain dengan code sama)
  let entity = await prisma.tenantEntity.findFirst({
    where: { tenantId: tenant.id, code: 'HQ' },
  });
  if (!entity) {
    entity = await prisma.tenantEntity.create({
      data: {
        id: 'entity-1',
        tenantId: tenant.id,
        name: 'Head Office',
        code: 'HQ',
        address: 'Jl. Sudirman No. 1',
        city: 'Jakarta',
        province: 'DKI Jakarta',
        timezone: 'Asia/Jakarta',
      },
    });
  }
  console.log(`Entity created: ${entity.name}`);

  // 3. Create Organizations
  const orgs = [
    { id: 'org-board', name: 'Board of Directors', code: 'BOD', level: 0 },
    { id: 'org-hr', name: 'Human Resources Division', code: 'HRD', level: 1, parentId: 'org-board' },
    { id: 'org-finance', name: 'Finance Division', code: 'FIN', level: 1, parentId: 'org-board' },
    { id: 'org-it', name: 'IT Division', code: 'IT', level: 1, parentId: 'org-board' },
    { id: 'org-operations', name: 'Operations Division', code: 'OPS', level: 1, parentId: 'org-board' },
  ];

  for (const org of orgs) {
    await prisma.organization.upsert({
      where: { id: org.id },
      update: {},
      create: { ...org, tenantId: 'default' },
    });
  }
  console.log(`${orgs.length} organizations created`);

  // 4. Create Departments
  const depts = [
    { id: 'dept-hr', name: 'HR Department', code: 'HR', organizationId: 'org-hr', level: 0 },
    { id: 'dept-recruitment', name: 'Recruitment', code: 'REC', organizationId: 'org-hr', parentId: 'dept-hr', level: 1 },
    { id: 'dept-payroll', name: 'Payroll', code: 'PYR', organizationId: 'org-hr', parentId: 'dept-hr', level: 1 },
    { id: 'dept-finance', name: 'Finance', code: 'FIN', organizationId: 'org-finance', level: 0 },
    { id: 'dept-accounting', name: 'Accounting', code: 'ACC', organizationId: 'org-finance', level: 0 },
    { id: 'dept-engineering', name: 'Engineering', code: 'ENG', organizationId: 'org-it', level: 0 },
    { id: 'dept-product', name: 'Product', code: 'PROD', organizationId: 'org-it', level: 0 },
  ];

  for (const dept of depts) {
    await prisma.department.upsert({
      where: { id: dept.id },
      update: {},
      create: { ...dept, tenantId: 'default' },
    });
  }
  console.log(`${depts.length} departments created`);

  // 5. Create Grades
  const grades = [
    { id: 'grade-1', name: 'Staff', code: 'STF', level: 1, maxOvertimeHoursPerMonth: 20 },
    { id: 'grade-2', name: 'Senior Staff', code: 'SST', level: 2, maxOvertimeHoursPerMonth: 20 },
    { id: 'grade-3', name: 'Supervisor', code: 'SPV', level: 3, maxOvertimeHoursPerMonth: 16 },
    { id: 'grade-4', name: 'Manager', code: 'MGR', level: 4, maxOvertimeHoursPerMonth: 12 },
    { id: 'grade-5', name: 'Senior Manager', code: 'SMG', level: 5, maxOvertimeHoursPerMonth: 8 },
    { id: 'grade-6', name: 'Director', code: 'DIR', level: 6, maxOvertimeHoursPerMonth: 8 },
  ];

  for (const g of grades) {
    await prisma.grade.upsert({
      where: { id: g.id },
      update: {},
      create: { ...g, tenantId: 'default' },
    });
  }
  console.log(`${grades.length} grades created`);

  // 6. Create Positions
  const positions = [
    { id: 'pos-ceo', name: 'Chief Executive Officer', code: 'CEO', departmentId: 'dept-hr', gradeId: 'grade-6', isHead: true },
    { id: 'pos-hr-manager', name: 'HR Manager', code: 'HRM', departmentId: 'dept-hr', gradeId: 'grade-4', isHead: true },
    { id: 'pos-recruiter', name: 'Recruiter', code: 'REC', departmentId: 'dept-recruitment', gradeId: 'grade-2' },
    { id: 'pos-payroll-spec', name: 'Payroll Specialist', code: 'PYR', departmentId: 'dept-payroll', gradeId: 'grade-2' },
    { id: 'pos-engineer', name: 'Software Engineer', code: 'ENG', departmentId: 'dept-engineering', gradeId: 'grade-2' },
    { id: 'pos-senior-eng', name: 'Senior Software Engineer', code: 'SSE', departmentId: 'dept-engineering', gradeId: 'grade-3' },
    { id: 'pos-fa', name: 'Finance Analyst', code: 'FAN', departmentId: 'dept-finance', gradeId: 'grade-2' },
  ];

  for (const p of positions) {
    await prisma.position.upsert({
      where: { id: p.id },
      update: {},
      create: { ...p, tenantId: 'default' },
    });
  }
  console.log(`${positions.length} positions created`);

  // 7. Create System Permissions
  // These strings MUST match the @Permissions(...) decorators used in controllers,
  // because the PermissionGuard reconstructs `${module}:${action}` and compares it
  // against the permission strings embedded in the JWT.
  const permissionStrings = [
    'admin:audit:create',
    'admin:audit:export',
    'admin:audit:read',
    'admin:auth:change-password',
    'admin:auth:logout',
    'admin:authz:check',
    'admin:entity:create',
    'admin:entity:read',
    'admin:feature-flag:create',
    'admin:feature-flag:read',
    'admin:feature-flag:update',
    'admin:integration:create',
    'admin:integration:delete',
    'admin:integration:read',
    'admin:integration:update',
    'admin:role:assign',
    'admin:role:create',
    'admin:role:delete',
    'admin:role:read',
    'admin:role:update',
    'admin:sso:create',
    'admin:sso:delete',
    'admin:sso:read',
    'admin:sso:update',
    'admin:tenant:create',
    'admin:tenant:read',
    'admin:tenant:update',
    'admin:user:create',
    'admin:user:delete',
    'admin:user:read',
    'admin:user:update',
    'admin:workflow:create',
    'admin:workflow:read',
    'admin:workflow:update',
    'analytics:read',
    'assets:assign',
    'assets:create',
    'assets:delete',
    'assets:disposal:approve',
    'assets:disposal:create',
    'assets:disposal:read',
    'assets:maintenance:approve',
    'assets:maintenance:create',
    'assets:maintenance:delete',
    'assets:maintenance:read',
    'assets:maintenance:update',
    'assets:read',
    'assets:request:approve',
    'assets:request:create',
    'assets:request:delete',
    'assets:request:read',
    'assets:transfer:approve',
    'assets:transfer:create',
    'assets:transfer:read',
    'assets:update',
    'attendance:correction:create',
    'attendance:correction:read',
    'attendance:biometric:enroll',
    'attendance:biometric:read',
    'attendance:approve',
    'attendance:create',
    'attendance:delete',
    'attendance:read',
    'attendance:update',
    'overtime:approve',
    'overtime:create',
    'leave:approve',
    'leave:create',
    'leave:read',
    'benefits:create',
    'benefits:delete',
    'benefits:enroll',
    'benefits:read',
    'benefits:update',
    'employee:create',
    'employee:delete',
    'employee:employment:create',
    'employee:employment:read',
    'employee:employment:update',
    'employee:medical:read',
    'employee:medical:update',
    'employee:movement:approve',
    'employee:movement:create',
    'employee:movement:history',
    'employee:movement:read',
    'employee:organization:create',
    'employee:organization:delete',
    'employee:organization:read',
    'employee:organization:update',
    'employee:read',
    'employee:update',
    'documents:manage',
    'documents:sign',
    'documents:view',
    'announcements:manage',
    'announcements:view',
    'succession:manage',
    'succession:view',
    'ess:attendance:clock',
    'ess:attendance:read',
    'ess:dashboard:read',
    'ess:leave:approve',
    'ess:leave:create',
    'ess:leave:read',
    'ess:notification:read',
    'ess:notification:update',
    'ess:onboarding:complete',
    'ess:onboarding:read',
    'ess:payslip:acknowledge',
    'ess:payslip:read',
    'ess:profile:read',
    'ess:profile:update',
    'ess:overtime:read',
    'ess:overtime:create',
    'ess:loan:read',
    'ess:document:read',
    'ess:announcement:read',
    'ess:shift:read',
    'ess:shift:swap',
    'ess:directory:read',
    'expense-claims:approve',
    'expense-claims:create',
    'expense-claims:manage',
    'expense-claims:pay',
    'expense-claims:read',
    'expense-claims:update',
    'holidays:create',
    'holidays:delete',
    'holidays:read',
    'holidays:update',
    'learning:create',
    'learning:read',
    'learning:update',
    'leave-balances:read',
    'leave-balances:update',
    'leave-requests:approve',
    'leave-requests:create',
    'leave-requests:read',
    'leave-requests:update',
    'leave-types:create',
    'leave-types:delete',
    'leave-types:read',
    'leave-types:update',
    'loans:approve',
    'loans:create',
    'loans:read',
    'overtime:approve',
    'overtime:create',
    'overtime:read',
    'overtime:update',
    'payroll:adjustment:create',
    'payroll:adjustment:read',
    'payroll:bank-transfer:export',
    'payroll:bank-transfer:read',
    'payroll:bpjs:read',
    'payroll:bpjs:update',
    'payroll:component:create',
    'payroll:component:delete',
    'payroll:component:read',
    'payroll:component:update',
    'payroll:period:close',
    'payroll:period:create',
    'payroll:period:delete',
    'payroll:period:read',
    'payroll:period:update',
    'payroll:payslip:acknowledge',
    'payroll:payslip:read',
    'payroll:report:export',
    'payroll:run:approve',
    'payroll:run:create',
    'payroll:run:delete',
    'payroll:run:lock',
    'payroll:run:process',
    'payroll:run:read',
    'payroll:run:update',
    'payroll:salary-component:create',
    'payroll:salary-component:read',
    'payroll:salary-component:update',
    'payroll:tax:read',
    'payroll:tax:update',
    'performance:calibration:create',
    'performance:calibration:finalize',
    'performance:calibration:read',
    'performance:cycle:complete',
    'performance:cycle:create',
    'performance:cycle:read',
    'performance:cycle:start',
    'performance:cycle:update',
    'performance:goal:approve',
    'performance:goal:create',
    'performance:goal:progress',
    'performance:goal:read',
    'performance:goal:update',
    'performance:read',
    'performance:review:create',
    'performance:review:read',
    'performance:review:submit',
    'performance:review:update',
    'recruitment:application:create',
    'recruitment:application:read',
    'recruitment:application:update',
    'recruitment:candidate:create',
    'recruitment:candidate:delete',
    'recruitment:candidate:read',
    'recruitment:candidate:update',
    'recruitment:interview:create',
    'recruitment:interview:read',
    'recruitment:interview:score',
    'recruitment:job:create',
    'recruitment:job:delete',
    'recruitment:job:publish',
    'recruitment:job:read',
    'recruitment:job:update',
    'recruitment:offer:approve',
    'recruitment:offer:create',
    'recruitment:offer:read',
    'recruitment:onboarding:complete',
    'recruitment:onboarding:create',
    'recruitment:onboarding:read',
    'recruitment:onboarding:update',
    'recruitment:referral:create',
    'recruitment:referral:read',
    'recruitment:referral:review',
    'recruitment:requisition:approve',
    'recruitment:requisition:create',
    'recruitment:requisition:read',
    'recruitment:requisition:update',
    'resignations:approve',
    'resignations:create',
    'resignations:offboard',
    'resignations:read',
    'resignations:clearance:create',
    'resignations:clearance:read',
    'resignations:clearance:issue',
    'resignations:clearance:revoke',
    'resignations:clearance:delete',
    'resignations:alumni:create',
    'resignations:alumni:read',
    'resignations:alumni:update',
    'resignations:alumni:delete',
    'rosters:create',
    'rosters:delete',
    'rosters:generate',
    'rosters:publish',
    'rosters:read',
    'rosters:update',
    'shifts:create',
    'shifts:delete',
    'shifts:read',
    'shifts:update',
    'attendance:shift-rotation:read',
    'attendance:shift-rotation:trigger',
    'severance:approve',
    'severance:create',
    'severance:pay',
    'severance:read',
    'thr:approve',
    'thr:create',
    'thr:pay',
    'thr:read',
    'severance:approve',
    'severance:create',
    'severance:pay',
    'severance:read',
    'disciplinary-cases:acknowledge',
    'disciplinary-cases:approve',
    'disciplinary-cases:create',
    'disciplinary-cases:read',
    'disciplinary-cases:update',
    'employee-relations:grievance:create',
    'employee-relations:grievance:read',
    'employee-relations:grievance:manage',
    'employee-relations:bipartite:read',
    'employee-relations:bipartite:manage',
    'incident-reports:create',
    'incident-reports:read',
    'incident-reports:update',
    'k3:dashboard',
    'ppe-assignments:create',
    'ppe-assignments:read',
    'ppe-assignments:update',
    'admin:branding:read',
    'admin:branding:update',
    'admin:user:assign',
    'admin:user:reset-password',
    'attendance:correction:approve',
    'attendance:live-tracking:read',
    'attendance:live-tracking:settings',
    'attendance:period:close',
    'attendance:territory:create',
    'attendance:territory:delete',
    'attendance:territory:read',
    'attendance:territory:update',
    'engagement_survey:create',
    'engagement_survey:delete',
    'engagement_survey:manage_actions',
    'engagement_survey:read',
    'engagement_survey:update',
    'engagement_survey:update_progress',
    'ess:attendance:live-tracking',
    'ess:engagement_survey:respond',
    'ess:forms:respond',
    'forms:create',
    'forms:read',
    'forms:update',
    'forms:delete',
    'forms:distribute',
    'forms:export',
    'feedback360:manage',
    'feedback360:review',
    'feedback360:submit',
    'feedback360:view',
    'idp:manage',
    'idp:view',
    'integrations:webhook:manage',
    'integrations:webhook:read',
    'lms:manage',
    'lms:view',
    'manpower_planning:approve',
    'manpower_planning:create',
    'manpower_planning:delete',
    'manpower_planning:link_requisition',
    'manpower_planning:read',
    'manpower_planning:submit',
    'manpower_planning:update',
    'manpower_planning:view_cost',
    'recruitment:offer:update',
    'wage:manage',
    'wage:view',
    'helpdesk:create',
    'helpdesk:manage',
    'helpdesk:view',
    'ebupot:manage',
    'ebupot:view',
    'tasks:manage',
    'tasks:view',
    'tasks:create',
    'forum:manage',
    'forum:view',
    'forum:create',
    'event-calendar:manage',
    'event-calendar:view',
    'compensation:manage',
    'compensation:view',
    'compensation:approve',
    // Platform billing / super admin (Fase 1)
    'platform:plan:read',
    'platform:plan:create',
    'platform:plan:update',
    'platform:subscription:read',
    'platform:subscription:create',
    'platform:subscription:update',
    'platform:invoice:read',
    'platform:invoice:create',
    'platform:invoice:update',
    'platform:usage:read',
    'platform:usage:update',
    'platform:billing:read',
    'platform:billing:update',
    // Platform control plane: tenant/entity, health, incidents, audit, support
    'platform:tenant:create',
    'platform:tenant:read',
    'platform:tenant:update',
    'platform:tenant:delete',
    'platform:entity:create',
    'platform:entity:read',
    'platform:entity:update',
    'platform:entity:delete',
    'platform:health:read',
    'platform:health:update',
    'platform:incident:create',
    'platform:incident:read',
    'platform:incident:update',
    'platform:access-log:read',
    'platform:support:create',
    'platform:support:read',
    'platform:support:update',
  ];

  for (const perm of permissionStrings) {
    const lastColon = perm.lastIndexOf(':');
    const module = perm.slice(0, lastColon);
    const action = perm.slice(lastColon + 1);
    await prisma.permission.upsert({
      where: { module_action: { module, action } },
      update: {},
      create: { module, action, description: perm },
    });
  }
  console.log(`${permissionStrings.length} permissions created`);

  // 8. Create Roles
  const roles = [
    { id: 'role-sysadmin', name: 'System Administrator', description: 'Full system access', isSystem: true },
    { id: 'role-hr', name: 'HR Admin', description: 'HR module management', isSystem: true },
    { id: 'role-manager', name: 'Manager', description: 'Team management', isSystem: true },
    { id: 'role-employee', name: 'Employee', description: 'Self service only', isSystem: false },
    {
      id: 'role-platform-owner',
      name: 'Platform Owner',
      description: 'Super admin platform: billing, paket, langganan, invoice',
      isSystem: true,
    },
  ];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { id: role.id },
      update: {},
      create: { ...role, tenantId: 'default' },
    });
  }
  console.log(`${roles.length} roles created`);

  // 9. Assign tenant permissions to System Admin. Platform permissions are
  // intentionally excluded: they belong to role-platform-owner + isPlatformAdmin.
  const allPermissions = await prisma.permission.findMany();
  const tenantPermissions = allPermissions.filter((perm) => !perm.module.startsWith('platform:'));
  for (const perm of tenantPermissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: 'role-sysadmin', permissionId: perm.id } },
      update: {},
      create: { roleId: 'role-sysadmin', permissionId: perm.id, scope: 'ALL' },
    });
  }
  console.log(`${tenantPermissions.length} tenant permissions assigned to System Admin`);

  // 9b. Assign Performance Management permissions to HR / Manager / Employee per PRD matrix
  const rolePermissions: Record<string, string[]> = {
    'role-hr': [
      'admin:audit:create',
      'admin:audit:export',
      'admin:audit:read',
      'admin:entity:create',
      'admin:entity:read',
      'attendance:biometric:enroll',
      'attendance:biometric:read',
      'admin:feature-flag:create',
      'admin:feature-flag:read',
      'admin:feature-flag:update',
      'admin:integration:create',
      'admin:integration:delete',
      'admin:integration:read',
      'admin:integration:update',
      'admin:role:assign',
      'admin:role:create',
      'admin:role:delete',
      'admin:role:read',
      'admin:role:update',
      'admin:user:create',
      'admin:user:delete',
      'admin:user:read',
      'admin:user:update',
      'admin:workflow:create',
      'admin:workflow:read',
      'admin:workflow:update',
      'analytics:read',
      'assets:assign',
      'assets:create',
      'assets:delete',
      'assets:disposal:approve',
      'assets:disposal:create',
      'assets:disposal:read',
      'assets:maintenance:approve',
      'assets:maintenance:create',
      'assets:maintenance:delete',
      'assets:maintenance:read',
      'assets:maintenance:update',
      'assets:read',
      'assets:request:approve',
      'assets:request:create',
      'assets:request:delete',
      'assets:request:read',
      'assets:transfer:approve',
      'assets:transfer:create',
      'assets:transfer:read',
      'assets:update',
      'attendance:correction:create',
      'attendance:correction:read',
      'attendance:create',
      'attendance:delete',
      'attendance:read',
      'attendance:update',
      'benefits:create',
      'benefits:delete',
      'benefits:enroll',
      'benefits:read',
      'benefits:update',
      'employee:create',
      'employee:delete',
      'employee:employment:create',
      'employee:employment:read',
      'employee:employment:update',
      'employee:medical:read',
      'employee:medical:update',
      'employee:movement:approve',
      'employee:movement:create',
      'employee:movement:history',
      'employee:movement:read',
      'employee:organization:create',
      'employee:organization:delete',
      'employee:organization:read',
      'employee:organization:update',
      'employee:read',
      'employee:update',
      'documents:manage',
      'documents:sign',
      'documents:view',
      'announcements:manage',
      'announcements:view',
      'employee-relations:grievance:create',
      'employee-relations:grievance:read',
      'employee-relations:grievance:manage',
      'employee-relations:bipartite:read',
      'employee-relations:bipartite:manage',
      'succession:manage',
      'succession:view',
      'expense-claims:approve',
      'expense-claims:create',
      'expense-claims:manage',
      'expense-claims:pay',
      'expense-claims:read',
      'expense-claims:update',
      'holidays:create',
      'holidays:delete',
      'holidays:read',
      'holidays:update',
      'learning:create',
      'learning:read',
      'learning:update',
      'leave-balances:read',
      'leave-balances:update',
      'leave-requests:approve',
      'leave-requests:create',
      'leave-requests:read',
      'leave-requests:update',
      'leave-types:create',
      'leave-types:delete',
      'leave-types:read',
      'leave-types:update',
      'loans:approve',
      'loans:create',
      'loans:read',
      'overtime:approve',
      'overtime:create',
      'overtime:read',
      'overtime:update',
      'payroll:adjustment:create',
      'payroll:adjustment:read',
      'payroll:bank-transfer:export',
      'payroll:bank-transfer:read',
      'payroll:bpjs:read',
      'payroll:bpjs:update',
      'payroll:component:create',
      'payroll:component:delete',
      'payroll:component:read',
      'payroll:component:update',
      'payroll:period:close',
      'payroll:period:create',
      'payroll:period:delete',
      'payroll:period:read',
      'payroll:period:update',
      'payroll:payslip:acknowledge',
      'payroll:payslip:read',
      'payroll:report:export',
      'payroll:run:approve',
      'payroll:run:create',
      'payroll:run:delete',
      'payroll:run:lock',
      'payroll:run:process',
      'payroll:run:read',
      'payroll:run:update',
      'payroll:salary-component:create',
      'payroll:salary-component:read',
      'payroll:salary-component:update',
      'payroll:tax:read',
      'payroll:tax:update',
      'performance:calibration:create',
      'performance:calibration:finalize',
      'performance:calibration:read',
      'performance:cycle:complete',
      'performance:cycle:create',
      'performance:cycle:read',
      'performance:cycle:start',
      'performance:cycle:update',
      'performance:goal:approve',
      'performance:goal:create',
      'performance:goal:progress',
      'performance:goal:read',
      'performance:goal:update',
      'performance:read',
      'performance:review:create',
      'performance:review:read',
      'performance:review:submit',
      'performance:review:update',
      'recruitment:application:create',
      'recruitment:application:read',
      'recruitment:application:update',
      'recruitment:candidate:create',
      'recruitment:candidate:delete',
      'recruitment:candidate:read',
      'recruitment:candidate:update',
      'recruitment:interview:create',
      'recruitment:interview:read',
      'recruitment:interview:score',
      'recruitment:job:create',
      'recruitment:job:delete',
      'recruitment:job:publish',
      'recruitment:job:read',
      'recruitment:job:update',
      'recruitment:offer:approve',
      'recruitment:offer:create',
      'recruitment:offer:read',
      'recruitment:onboarding:complete',
      'recruitment:onboarding:create',
      'recruitment:onboarding:read',
      'recruitment:onboarding:update',
      'recruitment:requisition:approve',
      'recruitment:requisition:create',
      'recruitment:requisition:read',
      'recruitment:requisition:update',
      'recruitment:referral:create',
      'recruitment:referral:read',
      'recruitment:referral:review',
      'resignations:approve',
      'resignations:create',
      'resignations:offboard',
      'resignations:read',
      'resignations:clearance:create',
      'resignations:clearance:read',
      'resignations:clearance:issue',
      'resignations:clearance:revoke',
      'resignations:clearance:delete',
      'resignations:alumni:create',
      'resignations:alumni:read',
      'resignations:alumni:update',
      'resignations:alumni:delete',
      'rosters:create',
      'rosters:delete',
      'rosters:generate',
      'rosters:publish',
      'rosters:read',
      'rosters:update',
      'shifts:create',
      'shifts:delete',
      'shifts:read',
      'shifts:update',
      'attendance:shift-rotation:read',
      'attendance:shift-rotation:trigger',
      'k3:dashboard',
      'helpdesk:create',
      'helpdesk:manage',
      'helpdesk:view',
      'ebupot:manage',
      'ebupot:view',
      'tasks:manage',
      'tasks:view',
      'tasks:create',
      'forum:manage',
      'forum:view',
      'forum:create',
      'compensation:manage',
      'compensation:view',
      'compensation:approve',
    ],
    'role-manager': [
      'analytics:read',
      'attendance:correction:read',
      'attendance:read',
      'employee:read',
      'employee-relations:bipartite:read',
      'employee:movement:read',
      'employee:movement:history',
      'employee:organization:read',
      'expense-claims:approve',
      'expense-claims:read',
      'forms:read',
      'holidays:read',
      'learning:read',
      'leave-balances:read',
      'leave-requests:approve',
      'leave-requests:read',
      'leave-types:read',
      'loans:approve',
      'loans:read',
      'overtime:approve',
      'overtime:read',
      'payroll:payslip:read',
      'payroll:run:read',
      'performance:calibration:read',
      'performance:goal:read',
      'performance:read',
      'performance:review:create',
      'performance:review:read',
      'performance:review:submit',
      'performance:review:update',
      'recruitment:application:read',
      'recruitment:candidate:read',
      'recruitment:interview:read',
      'recruitment:interview:score',
      'recruitment:job:read',
      'recruitment:offer:read',
      'recruitment:requisition:read',
      'recruitment:requisition:approve',
      'recruitment:referral:create',
      'recruitment:referral:read',
      'recruitment:referral:review',
      'resignations:approve',
      'resignations:read',
      'rosters:read',
      'shifts:read',
      'announcements:view',
      'documents:view',
      'tasks:view',
      'tasks:create',
      'forum:view',
      'forum:create',
      'compensation:view',
      'engagement_survey:read',
      'engagement_survey:manage_actions',
      'engagement_survey:update_progress',
      'forms:create',
      'forms:read',
      'forms:update',
      'forms:delete',
      'forms:distribute',
      'forms:export',
    ],
    'role-employee': [
      'analytics:read',
      'assets:read',
      'assets:request:create',
      'assets:request:read',
      'benefits:enroll',
      'benefits:read',
      'employee:read',
      'employee-relations:grievance:create',
      'employee-relations:grievance:read',
      'ess:attendance:clock',
      'ess:attendance:read',
      'ess:dashboard:read',
      'ess:directory:read',
      'ess:leave:create',
      'ess:leave:read',
      'ess:overtime:read',
      'ess:overtime:create',
      'ess:shift:read',
      'ess:shift:swap',
      'ess:loan:read',
      'ess:document:read',
      'ess:announcement:read',
      'ess:notification:read',
      'ess:notification:update',
      'ess:shift:swap',
      'ess:onboarding:complete',
      'ess:onboarding:read',
      'ess:payslip:acknowledge',
      'ess:payslip:read',
      'ess:profile:read',
      'ess:profile:update',
      'ess:engagement_survey:respond',
      'ess:forms:respond',
      'forms:read',
      'engagement_survey:read',
      'engagement_survey:update_progress',
      'expense-claims:create',
      'expense-claims:read',
      'expense-claims:update',
      'learning:read',
      'leave-balances:read',
      'leave-requests:create',
      'leave-requests:read',
      'loans:create',
      'loans:read',
      'payroll:payslip:read',
      'performance:goal:create',
      'performance:goal:progress',
      'performance:goal:read',
      'performance:goal:update',
      'performance:read',
      'performance:review:create',
      'performance:review:read',
      'performance:review:submit',
      'performance:review:update',
      'recruitment:referral:create',
      'recruitment:referral:read',
      'resignations:create',
      'announcements:view',
      'documents:view',
      'helpdesk:create',
      'helpdesk:view',
      'tasks:view',
      'tasks:create',
      'forum:view',
      'forum:create',
    ],
  };

  for (const [roleId, perms] of Object.entries(rolePermissions)) {
    for (const perm of perms) {
      const lastColon = perm.lastIndexOf(':');
      const module = perm.slice(0, lastColon);
      const action = perm.slice(lastColon + 1);
      const permission = await prisma.permission.findUnique({
        where: { module_action: { module, action } },
      });
      if (permission) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId, permissionId: permission.id } },
          update: {},
          create: { roleId, permissionId: permission.id, scope: 'ALL' },
        });
      }
    }
  }
  console.log('Performance permissions assigned to HR / Manager / Employee');

  // 9b-2. Cleanup legacy control-plane grants from tenant roles. Older seeds
  // gave admin:tenant:* to role-hr and platform:* to role-sysadmin.
  const tenantControlPlaneRoles = ['role-sysadmin', 'role-hr', 'role-manager', 'role-employee'];
  const tenantControlPlaneModules = [
    'admin:tenant',
    'admin:entity',
    'platform:plan',
    'platform:subscription',
    'platform:invoice',
    'platform:usage',
    'platform:billing',
    'platform:tenant',
    'platform:entity',
    'platform:health',
    'platform:incident',
    'platform:access-log',
    'platform:support',
  ];
  await prisma.rolePermission.deleteMany({
    where: {
      roleId: { in: tenantControlPlaneRoles },
      permission: { module: { in: tenantControlPlaneModules } },
    },
  });

  // 9c. Assign every platform permission to Platform Owner
  const platformOwnerPermissions = permissionStrings.filter((perm) =>
    perm.startsWith('platform:'),
  );
  for (const perm of platformOwnerPermissions) {
    const lastColon = perm.lastIndexOf(':');
    const module = perm.slice(0, lastColon);
    const action = perm.slice(lastColon + 1);
    const permission = await prisma.permission.findUnique({
      where: { module_action: { module, action } },
    });
    if (permission) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: 'role-platform-owner', permissionId: permission.id } },
        update: {},
        create: { roleId: 'role-platform-owner', permissionId: permission.id, scope: 'ALL' },
      });
    }
  }
  console.log('Platform billing permissions assigned to Platform Owner');

  // 9d. Seed default subscription plans
  const defaultPlans = [
    {
      code: 'STANDARD',
      name: 'Standard',
      priceMonthly: 750000,
      priceAnnual: 7500000,
      maxEmployees: 50,
      maxStorageMb: 5120,
      features: { payroll: true, attendance: true, recruitment: false, analytics: false, apiAccess: false },
    },
    {
      code: 'PROFESSIONAL',
      name: 'Professional',
      priceMonthly: 1500000,
      priceAnnual: 15000000,
      maxEmployees: 200,
      maxStorageMb: 25600,
      features: { payroll: true, attendance: true, recruitment: true, analytics: true, apiAccess: false },
    },
    {
      code: 'ENTERPRISE',
      name: 'Enterprise',
      priceMonthly: 3500000,
      priceAnnual: 35000000,
      maxEmployees: 0,
      maxStorageMb: 0,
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
  console.log(`${defaultPlans.length} default subscription plans seeded`);

  // 10. Create Admin User
  const adminPasswordHash = await bcrypt.hash('admin123', 12);
  const adminUser = await prisma.user.upsert({
    where: { id: 'user-admin' },
    update: { passwordHash: adminPasswordHash, isPlatformAdmin: true },
    create: {
      id: 'user-admin',
      tenantId: 'default',
      email: 'admin@flexy-hrms.com',
      fullName: 'System Administrator',
      status: 'ACTIVE',
      isPlatformAdmin: true,
      passwordHash: adminPasswordHash,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: 'user-admin', roleId: 'role-sysadmin' } },
    update: {},
    create: { userId: 'user-admin', roleId: 'role-sysadmin' },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: 'user-admin', roleId: 'role-platform-owner' } },
    update: {},
    create: { userId: 'user-admin', roleId: 'role-platform-owner' },
  });
  console.log(`Admin user created: ${adminUser.email}`);

  // 11. Create Sample Employees
  const employees = [
    { id: 'emp-001', employeeId: 'EMP001', fullName: 'Budi Santoso', email: 'budi@flexy-hrms.com', gender: 'MALE', status: 'ACTIVE' },
    { id: 'emp-002', employeeId: 'EMP002', fullName: 'Siti Rahayu', email: 'siti@flexy-hrms.com', gender: 'FEMALE', status: 'ACTIVE' },
    { id: 'emp-003', employeeId: 'EMP003', fullName: 'Ahmad Hidayat', email: 'ahmad@flexy-hrms.com', gender: 'MALE', status: 'ACTIVE' },
    { id: 'emp-004', employeeId: 'EMP004', fullName: 'Dewi Lestari', email: 'dewi@flexy-hrms.com', gender: 'FEMALE', status: 'ACTIVE' },
    { id: 'emp-005', employeeId: 'EMP005', fullName: 'Rudi Hermawan', email: 'rudi@flexy-hrms.com', gender: 'MALE', status: 'PENDING_ACTIVATION' },
  ];

  for (const emp of employees) {
    const payload = { ...emp, tenantId: 'default' };
    const existing = await prisma.employee.findUnique({ where: { id: emp.id } });
    if (existing) continue;
    try {
      await prisma.employee.create({ data: payload });
      console.log(`Employee created: ${emp.employeeId} ${emp.fullName}`);
    } catch (e: any) {
      console.warn(`Employee ${emp.employeeId} skipped: ${e.code ?? e.message}`);
    }
  }
  console.log(`${employees.length} employees created`);

  // 12. Create Employment Records
  const employments = [
    { employeeId: 'emp-001', positionId: 'pos-hr-manager', departmentId: 'dept-hr', gradeId: 'grade-4', type: 'PERMANENT', startDate: new Date('2020-01-01'), salary: 15000000 },
    { employeeId: 'emp-002', positionId: 'pos-recruiter', departmentId: 'dept-recruitment', gradeId: 'grade-2', type: 'PERMANENT', startDate: new Date('2021-03-15'), salary: 8000000 },
    { employeeId: 'emp-003', positionId: 'pos-engineer', departmentId: 'dept-engineering', gradeId: 'grade-2', type: 'PERMANENT', startDate: new Date('2022-06-01'), salary: 10000000 },
    { employeeId: 'emp-004', positionId: 'pos-fa', departmentId: 'dept-finance', gradeId: 'grade-2', type: 'CONTRACT', startDate: new Date('2023-01-01'), salary: 9000000 },
    { employeeId: 'emp-005', positionId: 'pos-senior-eng', departmentId: 'dept-engineering', gradeId: 'grade-3', type: 'PROBATION', startDate: new Date('2026-07-01'), salary: 12000000 },
  ];

  for (const emp of employments) {
    const id = `empl-${emp.employeeId}`;
    await prisma.employment.upsert({
      where: { id },
      update: {},
      create: { id, ...emp },
    });
  }
  console.log(`${employments.length} employment records created`);

  // 13. Create Leave Types
  const leaveTypes = [
    { id: 'leave-annual', name: 'Annual Leave', code: 'AL', isPaid: true, carryForwardLimit: 5, carryForwardExpiry: 'Q1_NEXT_YEAR' },
    { id: 'leave-sick', name: 'Sick Leave', code: 'SL', isPaid: true },
    { id: 'leave-marriage', name: 'Marriage Leave', code: 'ML', isPaid: true, maxConsecutiveDays: 3 },
    { id: 'leave-maternity', name: 'Maternity Leave', code: 'MATL', isPaid: true, maxConsecutiveDays: 90, genderRestriction: 'FEMALE' },
    { id: 'leave-miscarriage', name: 'Cuti Keguguran', code: 'CKG', isPaid: true, isBalanceDeducting: false, maxConsecutiveDays: 45, genderRestriction: 'FEMALE', requiresDocument: true },
    { id: 'leave-long', name: 'Cuti Besar', code: 'LONG', isPaid: true, isBalanceDeducting: false, minServiceMonths: 72, maxConsecutiveDays: 30 },
    { id: 'leave-adoption', name: 'Cuti Adopsi', code: 'ADP', isPaid: true, maxConsecutiveDays: 30, requiresDocument: true },
    { id: 'leave-unpaid', name: 'Unpaid Leave', code: 'UL', isPaid: false, allowNegativeBalance: true },
    // Addendum v1.2 FR-18 + BR-11: jenis izin non-deducting (tidak memotong saldo)
    { id: 'leave-menstrual', name: 'Cuti Haid', code: 'CL', isPaid: true, isBalanceDeducting: false, sameDayApproval: true, carryForwardLimit: 0, requiresDocument: false },
    { id: 'leave-bereavement', name: 'Cuti Duka (Keluarga Inti)', code: 'CK', isPaid: true, isBalanceDeducting: false, maxConsecutiveDays: 2 },
    { id: 'leave-marry-child', name: 'Cuti Menikahkan/Mengkhitankan Anak', code: 'CMA', isPaid: true, isBalanceDeducting: false, maxConsecutiveDays: 2 },
    { id: 'leave-spouse-birth', name: 'Cuti Istri Melahirkan/Keguguran', code: 'CIM', isPaid: true, isBalanceDeducting: false, maxConsecutiveDays: 2 },
    { id: 'leave-personal', name: 'Izin Pribadi', code: 'IP', isPaid: false, isBalanceDeducting: false, allowNegativeBalance: true },
  ];

  for (const lt of leaveTypes) {
    await prisma.leaveType.upsert({
      where: { id: lt.id },
      update: {},
      create: { ...lt, tenantId: 'default' },
    });
  }
  console.log(`${leaveTypes.length} leave types created`);

  // 14. Create Leave Balances for 2026
  for (const emp of employees) {
    if (emp.status === 'ACTIVE') {
      for (const lt of leaveTypes) {
        if (lt.isPaid) {
          const balanceId = `bal-${emp.id}-${lt.id}-2026`;
          await prisma.leaveBalance.upsert({
            where: { id: balanceId },
            update: {},
            create: {
              id: balanceId,
              tenantId: 'default',
              employeeId: emp.id,
              leaveTypeId: lt.id,
              year: 2026,
              totalEntitled: lt.code === 'MATL' ? 90 : 12,
            },
          });
        }
      }
    }
  }
  console.log('Leave balances created');

  // 15. Create Payroll Components
  const components = [
    { id: 'comp-basic', name: 'Basic Salary', code: 'BASIC', type: 'ALLOWANCE', category: 'FIXED', isTaxable: true },
    { id: 'comp-transport', name: 'Transport Allowance', code: 'TRANSPORT', type: 'ALLOWANCE', category: 'FIXED', isTaxable: true, value: 500000 },
    { id: 'comp-meal', name: 'Meal Allowance', code: 'MEAL', type: 'ALLOWANCE', category: 'FIXED', isTaxable: false, value: 300000 },
    { id: 'comp-thr', name: 'THR', code: 'THR', type: 'THR', category: 'VARIABLE', isTaxable: true },
    { id: 'comp-bpjs-kes', name: 'BPJS Kesehatan', code: 'BPJS-KES', type: 'BPJS_KES', category: 'FIXED' },
    { id: 'comp-bpjs-jht', name: 'BPJS JHT', code: 'BPJS-JHT', type: 'BPJS_KET', category: 'FIXED' },
    { id: 'comp-pph21', name: 'PPh 21', code: 'PPH21', type: 'PPH21', category: 'FIXED' },
    { id: 'comp-loan', name: 'Loan Deduction', code: 'LOAN', type: 'LOAN', category: 'VARIABLE' },
  ];

  for (const comp of components) {
    await prisma.payrollComponent.upsert({
      where: { id: comp.id },
      update: {},
      create: { ...comp, tenantId: 'default' },
    });
  }
  console.log(`${components.length} payroll components created`);

  // 16. Create Shifts
  const shifts = [
    { id: 'shift-office', name: 'Office Hours', code: 'OFFICE', startTime: '08:00', endTime: '17:00', breakStart: '12:00', breakEnd: '13:00' },
    { id: 'shift-night', name: 'Night Shift', code: 'NIGHT', startTime: '20:00', endTime: '05:00', isNightShift: true },
  ];

  for (const shift of shifts) {
    await prisma.shift.upsert({
      where: { id: shift.id },
      update: {},
      create: { ...shift, tenantId: 'default' },
    });
  }
  console.log(`${shifts.length} shifts created`);

  // 17. Create BPJS Config
  const bpjsKes = await prisma.bpjsConfig.upsert({
    where: { id: 'bpjs-kes-2026' },
    update: {},
    create: {
      id: 'bpjs-kes-2026',
      tenantId: 'default',
      type: 'KES',
      kesEmployerRate: 0.04,
      kesEmployeeRate: 0.01,
      jkmRate: 0.003,
      jkkRate: 0.0024,
      jhtEmployerRate: 0.037,
      jhtEmployeeRate: 0.02,
      pensionEmployerRate: 0.02,
      pensionEmployeeRate: 0.01,
      maxWageLimit: 12000000,
      effectiveDate: new Date('2026-01-01'),
    },
  });
  console.log(`BPJS config created: ${bpjsKes.type}`);

  // 18. Create Tax Config
  const taxConfig = await prisma.taxConfig.upsert({
    where: { id: 'tax-2026' },
    update: {},
    create: {
      id: 'tax-2026',
      tenantId: 'default',
      taxMethod: 'TER',
      ptkp: 54000000,
      effectiveDate: new Date('2026-01-01'),
    },
  });
  console.log(`Tax config created: ${taxConfig.taxMethod}`);

  // 19. Create Preset Salary Components (tunjangan preset)
  const presetComponents = [
    { id: 'comp-transport', name: 'Uang Transport', code: 'TRANSPORT', type: 'ALLOWANCE', calculationMethod: 'FIXED', defaultValue: 100000, isTaxable: true, isActive: true },
    { id: 'comp-meal', name: 'Uang Makan', code: 'MEAL', type: 'ALLOWANCE', calculationMethod: 'FIXED', defaultValue: 150000, isTaxable: true, isActive: true },
    { id: 'comp-communication', name: 'Uang Komunikasi', code: 'COMM', type: 'ALLOWANCE', calculationMethod: 'FIXED', defaultValue: 50000, isTaxable: true, isActive: true },
    { id: 'comp-position', name: 'Tunjangan Jabatan', code: 'POSITION', type: 'ALLOWANCE', calculationMethod: 'FIXED', defaultValue: 0, isTaxable: true, isActive: true },
    { id: 'comp-supervision', name: 'Tunjangan Pengawasan', code: 'SUPERVISION', type: 'ALLOWANCE', calculationMethod: 'FIXED', defaultValue: 0, isTaxable: true, isActive: true },
    { id: 'comp-honor', name: 'Tunjangan Kehormatan', code: 'HONOR', type: 'ALLOWANCE', calculationMethod: 'FIXED', defaultValue: 0, isTaxable: true, isActive: true },
  ];
  for (const c of presetComponents) {
    await prisma.payrollComponent.upsert({
      where: { id: c.id },
      update: {},
      create: { ...c, tenantId: 'default' },
    });
  }
  console.log(`${presetComponents.length} preset salary components created`);

  // 20. Create Tenant Branding
  await prisma.tenantBranding.upsert({
    where: { tenantId: 'default' },
    update: {},
    create: {
      tenantId: 'default',
      primaryColor: '#2563EB',
      secondaryColor: '#7C3AED',
    },
  });
  console.log('Tenant branding created for default tenant');

  console.log('\n✅ Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
