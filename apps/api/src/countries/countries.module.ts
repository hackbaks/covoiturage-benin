import { Module } from '@nestjs/common';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { AdminCountriesController, CountriesController } from './countries.controller';
import { CountriesService } from './countries.service';

@Module({
  controllers: [CountriesController, AdminCountriesController],
  providers: [CountriesService, AuditService, RolesGuard],
  exports: [CountriesService],
})
export class CountriesModule {}
