import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { DRIVER_STATUSES } from '../drivers/driver-status';
import { ReportStatus, VerificationStatus } from '@prisma/client';

/**
 * Pagination validée. Un nombre invalide est refusé (400) : l'ancien `DefaultValuePipe + ParseIntPipe`
 * remplaçait silencieusement une valeur illisible par la valeur par défaut, car le ValidationPipe global
 * convertit déjà « abc » en NaN avant lui.
 */
export class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class StatsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365) days?: number;
}

export class ReportsQuery extends PageQuery {
  @IsOptional() @IsEnum(ReportStatus) status?: ReportStatus;
}

/**
 * Filtre `status` de la liste des conducteurs : soit un statut de vérification stocké (historique : SUBMITTED, UNDER_REVIEW,
 * VERIFIED, TO_COMPLETE, REJECTED), soit un statut du cahier des charges calculé (DRAFT, PENDING_REVIEW, APPROVED, REJECTED,
 * SUSPENDED, EXPIRED). REJECTED existe dans les deux : il s'entend au sens du cahier (refusé et non suspendu).
 */
export const DRIVER_LIST_STATUSES = [...Object.values(VerificationStatus), ...DRIVER_STATUSES.filter((s) => !(s in VerificationStatus))] as const;
export class DriversQuery extends PageQuery {
  @IsOptional() @IsIn(DRIVER_LIST_STATUSES) status?: (typeof DRIVER_LIST_STATUSES)[number];
}
