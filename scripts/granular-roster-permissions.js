// Idempoten: menambahkan permission granular roster lifecycle (parity Talenta).
// Aman dijalankan berulang; tidak menyentuh data lain.
// Usage: node scripts/granular-roster-permissions.js
const { PrismaClient } = require('@prisma/client');
// Muat .env dari root monorepo agar DATABASE_URL tersedia saat dijalankan manual.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const prisma = new PrismaClient();

async function main() {
  const perms = ['rosters:generate', 'rosters:publish'];
  for (const p of perms) {
    const lastColon = p.lastIndexOf(':');
    const module = p.slice(0, lastColon);
    const action = p.slice(lastColon + 1);
    await prisma.permission.upsert({
      where: { module_action: { module, action } },
      update: {},
      create: { module, action, description: p },
    });
    console.log(`permission ensured: ${p}`);
  }

  const rows = await prisma.permission.findMany({
    where: { description: { in: perms } },
    select: { id: true, module: true, action: true },
  });

  for (const roleId of ['role-sysadmin', 'role-hr']) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) {
      console.log(`skip ${roleId} (not found)`);
      continue;
    }
    for (const perm of rows) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: perm.id } },
        update: {},
        create: { roleId, permissionId: perm.id, scope: 'ALL' },
      });
      console.log(`assigned ${perm.module}:${perm.action} -> ${roleId}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
