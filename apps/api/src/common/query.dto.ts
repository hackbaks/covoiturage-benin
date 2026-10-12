import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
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

export class DriversQuery extends PageQuery {
  @IsOptional() @IsEnum(VerificationStatus) status?: VerificationStatus;
}
