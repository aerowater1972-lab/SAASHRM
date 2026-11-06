import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('RBAC matrix (regression)', () => {
  let app: INestApplication;
  let employeeToken: string;
  let adminToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    const loginEmp = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .set('x-tenant-id', 'default')
      .send({ email: 'budi@flexy.local', password: 'password123' });
    employeeToken = loginEmp.body.accessToken;

    const loginAdmin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .set('x-tenant-id', 'default')
      .send({ email: 'admin@flexy.local', password: 'admin123' });
    adminToken = loginAdmin.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  const asEmployee = (req: request.Test) =>
    req.set('Authorization', `Bearer ${employeeToken}`).set('x-tenant-id', 'default');
  const asAdmin = (req: request.Test) =>
    req.set('Authorization', `Bearer ${adminToken}`).set('x-tenant-id', 'default');

  // Employees
  it('employee cannot list all employees', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/employees')).expect(403);
  });
  it('employee cannot read another employee record', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/employees/6bd65a39-6d41-4691-9f08-cac9e4892936')).expect(403);
  });
  it('employee can read own record', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/employees/0a30ca0c-f9fa-495c-88ac-ed4deee8ee94')).expect(200);
  });
  it('employee cannot access admin users', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/admin/users')).expect(403);
  });

  // Payroll
  it('employee cannot list payroll runs', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/payroll/runs')).expect(403);
  });
  it('employee cannot generate payroll', async () => {
    await asEmployee(request(app.getHttpServer()).post('/api/v1/payroll/runs')).expect(403);
  });

  // Expenses
  it('employee cannot approve expense claims', async () => {
    await asEmployee(request(app.getHttpServer()).patch('/api/v1/expense/claims/00000000-0000-0000-0000-000000000000/approve')).expect((res) => {
      if (res.status === 200) throw new Error('expected non-200');
    });
  });

  // Leave approval
  it('employee cannot approve leave requests', async () => {
    await asEmployee(request(app.getHttpServer()).patch('/api/v1/attendance/leave-requests/00000000-0000-0000-0000-000000000000/approve')).expect((res) => {
      if (res.status === 200) throw new Error('expected non-200');
    });
  });

  // Resignation approval
  it('employee cannot approve resignations', async () => {
    await asEmployee(request(app.getHttpServer()).put('/api/v1/resignation/requests/00000000-0000-0000-0000-000000000000/approve')).expect((res) => {
      if (res.status === 200) throw new Error('expected non-200');
    });
  });

  // Audit logs
  it('employee cannot read audit logs', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/admin/audit/logs')).expect(403);
  });

  // Platform console
  it('employee cannot access platform overview', async () => {
    await asEmployee(request(app.getHttpServer()).get('/api/v1/admin/platform/overview')).expect(403);
  });
  it('admin (tenant) cannot access platform overview', async () => {
    await asAdmin(request(app.getHttpServer()).get('/api/v1/admin/platform/overview')).expect(403);
  });
});
