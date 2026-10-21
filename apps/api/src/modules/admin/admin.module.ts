import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '@common/prisma/prisma.module';
import { CsrfGuard } from '@common/guards/csrf.guard';

import { TenantController } from './controllers/tenant.controller';
import { RoleController, UserRoleController, PermissionsController } from './controllers/role.controller';
import { WorkflowController, WorkflowInstanceController } from './controllers/workflow.controller';
import { AuditController } from './controllers/audit.controller';
import { AuthController } from './controllers/auth.controller';
import { AuthzController } from './controllers/authz.controller';
import { FeatureFlagController } from './controllers/feature-flag.controller';
import { IntegrationController } from './controllers/integration.controller';
import { UserManagementController } from './controllers/user-management.controller';
import { PlatformController } from './controllers/platform.controller';
import { CustomerPortalController } from './controllers/customer-portal.controller';
import { BulkImportController } from './controllers/bulk-import.controller';

import { TenantService } from './services/tenant.service';
import { RoleService } from './services/role.service';
import { WorkflowService } from './services/workflow.service';
import { AuditService } from './services/audit.service';
import { AuthService } from './services/auth.service';
import { AuthzService } from './services/authz.service';
import { FeatureFlagService } from './services/feature-flag.service';
import { IntegrationService } from './services/integration.service';
import { UserManagementService } from './services/user-management.service';
import { BulkImportService } from './services/bulk-import.service';
import { SsoService } from './services/sso.service';
import { PlatformAuditService } from './services/platform-audit.service';
import { PlatformService } from './services/platform.service';
import { PlatformSupportService } from './services/platform-support.service';
import { IntegrationsModule } from '@modules/integrations/integrations.module';

@Global()
@Module({
  imports: [ConfigModule, IntegrationsModule],
  controllers: [
    TenantController,
    RoleController,
    UserRoleController,
    PermissionsController,
    WorkflowController,
    WorkflowInstanceController,
    AuditController,
    AuthController,
    AuthzController,
    FeatureFlagController,
    IntegrationController,
    UserManagementController,
    PlatformController,
    CustomerPortalController,
    BulkImportController,
  ],
  providers: [
    TenantService,
    RoleService,
    WorkflowService,
    AuditService,
    AuthService,
    AuthzService,
    FeatureFlagService,
    IntegrationService,
    UserManagementService,
    BulkImportService,
    SsoService,
    PlatformAuditService,
    PlatformService,
    PlatformSupportService,
    CsrfGuard,
  ],
  exports: [
    TenantService,
    RoleService,
    WorkflowService,
    AuditService,
    AuthzService,
    AuthService,
    FeatureFlagService,
    IntegrationService,
    SsoService,
    PlatformAuditService,
    PlatformService,
    PlatformSupportService,
  ],
})
export class AdminModule {}


