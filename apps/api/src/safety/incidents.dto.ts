import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES, INCIDENT_STATUS_INPUTS, INCIDENT_UPLOAD_TYPES, MAX_ATTACHMENTS } from './incident-rules';

/** Plafond d'un remboursement saisi par l'équipe (FCFA) : garde-fou contre une faute de frappe, le solde du paiement reste la limite réelle. */
export const MAX_REFUND_XOF = 10_000_000;

export class CreateIncidentDto {
  @ApiProperty({ enum: INCIDENT_CATEGORIES }) @IsIn([...INCIDENT_CATEGORIES]) category: string;
  @ApiProperty({ enum: INCIDENT_SEVERITIES }) @IsIn([...INCIDENT_SEVERITIES]) severity: 'LOW' | 'MEDIUM' | 'CRITICAL';
  @ApiProperty() @IsString() @MinLength(10, { message: 'Décrivez le problème en quelques phrases (10 caractères minimum)' }) @MaxLength(2000) description: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() tripId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() bookingId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() paymentId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() targetId?: string;
  @ApiProperty({ required: false, description: 'Clés renvoyées par POST /incidents/upload-url' })
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ATTACHMENTS) @IsString({ each: true }) @MaxLength(200, { each: true }) attachments?: string[];
}

export class IncidentUploadUrlDto {
  @ApiProperty({ enum: INCIDENT_UPLOAD_TYPES })
  @IsIn([...INCIDENT_UPLOAD_TYPES], { message: 'Format accepté : JPEG, PNG ou PDF' }) contentType: string;
}

export class IncidentMessageDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(2) @MaxLength(1000) body?: string;
  /** Nom du champ utilisé par le back-office : équivalent de `body`. */
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(2) @MaxLength(1000) message?: string;
  /** Note interne (équipe seulement) : invisible de l'auteur et sans notification. */
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() internal?: boolean;
}

export class IncidentListQueryDto {
  @IsOptional() @IsIn([...INCIDENT_STATUS_INPUTS]) status?: string;
  @IsOptional() @IsIn([...INCIDENT_SEVERITIES]) severity?: string;
  @IsOptional() @IsIn([...INCIDENT_CATEGORIES]) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class UpdateIncidentDto {
  @ApiProperty({ required: false, enum: ['WAITING_DETAILS', 'IN_REVIEW'], description: 'Les anciens noms AWAITING_DETAILS et INVESTIGATING sont acceptés' })
  @IsOptional() @IsIn(['WAITING_DETAILS', 'IN_REVIEW', 'AWAITING_DETAILS', 'INVESTIGATING', 'RECEIVED', 'OPEN']) status?: string;
  /** Escalade (équivalent de `action: ESCALATE`) avec son motif. */
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() escalated?: boolean;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) escalationReason?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsIn([...INCIDENT_SEVERITIES]) severity?: 'LOW' | 'MEDIUM' | 'CRITICAL';
  @ApiProperty({ required: false, enum: ['REFUND', 'SUSPEND_DRIVER', 'ESCALATE', 'NOTE', 'FREEZE'] }) @IsOptional() @IsIn(['REFUND', 'SUSPEND_DRIVER', 'ESCALATE', 'NOTE', 'FREEZE']) action?: 'REFUND' | 'SUSPEND_DRIVER' | 'ESCALATE' | 'NOTE' | 'FREEZE';
  @ApiProperty({ required: false, description: 'Montant du remboursement (FCFA) ; par défaut le solde' }) @IsOptional() @IsInt() @Min(1) @Max(MAX_REFUND_XOF) refundAmountXof?: number;
  @ApiProperty({ required: false, description: 'Motif de l’action (obligatoire pour une suspension, un remboursement ou une escalade)' })
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export const RESOLUTION_OUTCOMES = ['REFUND_FULL', 'REFUND_PARTIAL', 'RELEASE_TO_DRIVER', 'NO_FINANCIAL_ACTION'] as const;
export type ResolutionOutcome = (typeof RESOLUTION_OUTCOMES)[number];

export class ResolveIncidentDto {
  @ApiProperty({ description: 'Décision motivée (obligatoire), communiquée à l’auteur' })
  @IsOptional() @IsString() @MinLength(10, { message: 'Une décision motivée est obligatoire (10 caractères minimum)' }) @MaxLength(1000) decision?: string;
  /** Nom du champ utilisé par le back-office : équivalent de `decision`. */
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(10, { message: 'Une décision motivée est obligatoire (10 caractères minimum)' }) @MaxLength(1000) resolution?: string;
  @ApiProperty({ required: false, enum: RESOLUTION_OUTCOMES }) @IsOptional() @IsIn([...RESOLUTION_OUTCOMES]) outcome?: ResolutionOutcome;
  /** Mesure prise, vocabulaire du back-office : traduite en issue financière, suspension ou escalade. */
  @ApiProperty({ required: false, enum: ['NONE', 'REFUND', 'SUSPENSION', 'MODERATION', 'ESCALATION'] })
  @IsOptional() @IsIn(['NONE', 'REFUND', 'SUSPENSION', 'MODERATION', 'ESCALATION']) action?: string;
  @ApiProperty({ required: false, enum: ['RESOLVED', 'DISMISSED'] }) @IsOptional() @IsIn(['RESOLVED', 'DISMISSED']) status?: 'RESOLVED' | 'DISMISSED';
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(MAX_REFUND_XOF) refundAmountXof?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() suspendTarget?: boolean;
}
