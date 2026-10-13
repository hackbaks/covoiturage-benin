import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) rating: number;
  @ApiProperty({ required: false, description: 'Ponctualité' }) @IsOptional() @IsInt() @Min(1) @Max(5) punctuality?: number;
  @ApiProperty({ required: false, description: 'Comportement et respect' }) @IsOptional() @IsInt() @Min(1) @Max(5) respect?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(5) communication?: number;
  @ApiProperty({ required: false, description: 'Conducteur uniquement' }) @IsOptional() @IsInt() @Min(1) @Max(5) driving?: number;
  @ApiProperty({ required: false, description: 'Respect des engagements (lieu, heure, prix annoncés)' }) @IsOptional() @IsInt() @Min(1) @Max(5) commitment?: number;
  @ApiProperty({ required: false, description: 'Qualité du trajet' }) @IsOptional() @IsInt() @Min(1) @Max(5) tripQuality?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

/** Évaluation déposée depuis un trajet : un conducteur précise le passager évalué s'ils sont plusieurs. */
export class CreateTripReviewDto extends CreateReviewDto {
  @ApiProperty({ required: false, description: 'Passager évalué (conducteur uniquement, si plusieurs passagers)' })
  @IsOptional() @IsUUID() passengerId?: string;
}

export class ModerateReviewDto {
  @IsBoolean() approve: boolean;
}

export class ReportReviewDto {
  @IsString() @MaxLength(300) reason: string;
}

export class DisputeReviewDto {
  @ApiProperty({ minLength: 5 }) @IsString() @MinLength(5) @MaxLength(300) reason: string;
}

/** Motif obligatoire : il est conservé dans le journal d'audit. */
export class DeleteReviewDto {
  @ApiProperty({ minLength: 5 }) @IsString() @MinLength(5) @MaxLength(300) reason: string;
}

export class RatingsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}
