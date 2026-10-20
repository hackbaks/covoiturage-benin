import { Module } from '@nestjs/common';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

// AuditService est fourni ici (comme dans les autres modules) : dépendre de DriversModule pour lui seul créait un cycle
// avec TripsModule, que DriversModule doit pouvoir importer pour annuler les trajets d'un conducteur suspendu.
@Module({ controllers: [ReviewsController], providers: [ReviewsService, AuditService, RolesGuard], exports: [ReviewsService] })
export class ReviewsModule {}
