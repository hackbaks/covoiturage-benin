import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DocumentType } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { PageQuery } from '../common/query.dto';
import { AdminQueuesService, SUSPENSION_OUTCOMES, SuspensionOutcome } from './admin-queues.service';

class PendingDocumentsQuery extends PageQuery {
  @IsOptional() @IsUUID() countryId?: string;
  @IsOptional() @IsEnum(DocumentType) type?: DocumentType;
}

class SuspensionCancelledQuery extends PageQuery {
  /** `failed` = échecs à reprendre. */
  @IsOptional() @IsIn(SUSPENSION_OUTCOMES) outcome?: SuspensionOutcome;
}

/**
 * Files de travail et compteurs du back-office (étape 8). Déclaré avant `AdminController` : ses routes statiques
 * (`admin/trips/suspension-cancelled`) doivent précéder `admin/trips/:id`. Pagination `take`/`skip` (20 par défaut, 100 au plus).
 */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminQueuesController {
  constructor(private readonly queues: AdminQueuesService) {}

  @Get('documents/pending')
  @AdminRoles('VERIFICATION', 'SUPPORT')
  @ApiOperation({ summary: 'Pièces à examiner (du plus ancien au plus récent)' })
  pendingDocuments(@Query() q: PendingDocumentsQuery) {
    return this.queues.pendingDocuments(q);
  }

  @Get('vehicles/blocked')
  @AdminRoles('VERIFICATION', 'SUPPORT')
  @ApiOperation({ summary: 'Véhicules actifs dont les pièces exigées ne sont pas en règle' })
  blockedVehicles(@Query() q: PageQuery) {
    return this.queues.blockedVehicles(q);
  }

  @Get('trips/suspension-cancelled')
  @AdminRoles('MODERATION', 'SUPPORT')
  @ApiOperation({ summary: 'Trajets annulés à cause d’une suspension, avec le sort de leurs passagers' })
  suspensionCancelled(@Query() q: SuspensionCancelledQuery) {
    return this.queues.suspensionCancelledTrips(q);
  }

  @Get('dashboard/verification')
  @AdminRoles('VERIFICATION', 'SUPPORT')
  @ApiOperation({ summary: 'Compteurs de la vérification des pièces' })
  verificationDashboard() {
    return this.queues.verificationDashboard();
  }
}
