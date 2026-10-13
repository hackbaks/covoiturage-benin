import { Module } from '@nestjs/common';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { IdentityAdminController, IdentityController } from './identity.controller';
import { IdentityService } from './identity.service';

@Module({
  controllers: [IdentityController, IdentityAdminController],
  providers: [IdentityService, AuditService, RolesGuard],
  exports: [IdentityService],
})
export class IdentityModule {}
