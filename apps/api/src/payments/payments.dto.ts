import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PAYMENT_METHODS, PaymentMethod } from './constants';

export class ProcessPaymentDto {
  @ApiProperty() @IsUUID() bookingId: string;
  @ApiProperty({ enum: PAYMENT_METHODS }) @IsIn([...PAYMENT_METHODS]) method: PaymentMethod;
  @ApiProperty({ example: '+22997000001', description: 'Numéro Mobile Money à débiter (jamais conservé en clair)' })
  @Matches(/^\+?[0-9 .-]{8,20}$/, { message: 'Numéro de téléphone invalide' })
  phone: string;
}

export class ManualRefundDto {
  @ApiProperty({ required: false, description: 'Montant à rembourser en FCFA ; par défaut le solde restant' })
  @IsOptional() @IsInt() @Min(1) amountXof?: number;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

export class DisputeDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class CommissionDto {
  @ApiProperty({ enum: ['PERCENT', 'FIXED'] }) @IsIn(['PERCENT', 'FIXED']) mode: 'PERCENT' | 'FIXED';
  @ApiProperty() @IsNumber() value: number;
  @ApiProperty({ enum: ['DRIVER', 'PASSENGER'] }) @IsIn(['DRIVER', 'PASSENGER']) chargedTo: 'DRIVER' | 'PASSENGER';
}

export class CancellationTierDto {
  @ApiProperty() @IsNumber() minHours: number;
  @ApiProperty() @IsNumber() penaltyPct: number;
}

export class CancellationDto {
  @ApiProperty({ type: [CancellationTierDto] }) @IsArray() @ValidateNested({ each: true }) @Type(() => CancellationTierDto) tiers: CancellationTierDto[];
}

export class PayoutScheduleDto {
  @ApiProperty({ description: 'Délai entre la fin du trajet et le reversement, en heures' })
  @IsInt() @Min(0) @Max(720)
  delayHours: number;
}

export class QuoteQuery {
  @IsUUID() tripId: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) seats?: number;
}

const TYPES = ['PAYMENT', 'REFUND', 'PAYOUT'] as const;
const STATUSES = ['PENDING', 'HELD', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'RELEASED', 'DISPUTED', 'DONE', 'PAID', 'FROZEN'];
export type HistoryType = (typeof TYPES)[number];

export class HistoryQuery {
  @IsOptional() @Type(() => Date) from?: Date;
  @IsOptional() @Type(() => Date) to?: Date;
  @IsOptional() @IsIn([...TYPES]) type?: HistoryType;
  @IsOptional() @IsIn(STATUSES) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class ExportQuery {
  @IsOptional() @Type(() => Date) from?: Date;
  @IsOptional() @Type(() => Date) to?: Date;
  @IsOptional() @IsIn([...TYPES]) type?: HistoryType;
  @IsOptional() @IsIn(STATUSES) status?: string;
  @IsOptional() @IsString() @MaxLength(10) format?: string;
}

export class FinanceAuditQuery {
  @IsOptional() @IsUUID() paymentId?: string;
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsIn(['PAYMENT', 'COMMISSION', 'REFUND', 'PENALTY', 'PAYOUT']) type?: string;
  @IsOptional() @Type(() => Date) from?: Date;
  @IsOptional() @Type(() => Date) to?: Date;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class FinanceSummaryQuery {
  @IsOptional() @Type(() => Date) from?: Date;
  @IsOptional() @Type(() => Date) to?: Date;
}

export class PayoutsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class PayoutAccountDto {
  @ApiProperty({ enum: PAYMENT_METHODS }) @IsIn([...PAYMENT_METHODS]) method: PaymentMethod;
  @ApiProperty({ example: '+22997000001', description: 'Numéro Mobile Money de reversement (distinct, au besoin, du numéro de connexion)' })
  @Matches(/^\+?[0-9 .-]{8,20}$/, { message: 'Numéro de téléphone invalide' })
  phone: string;
}

export class VerifyPayoutAccountDto {
  @ApiProperty({ example: '123456' }) @Matches(/^[0-9]{6}$/, { message: 'Code à 6 chiffres' }) code: string;
}

export class ReconciliationQuery {
  @IsOptional() @IsIn(['OPEN', 'AUTO_HANDLED', 'RESOLVED', 'IGNORED']) status?: 'OPEN' | 'AUTO_HANDLED' | 'RESOLVED' | 'IGNORED';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class ReconciliationRunDto {
  @ApiProperty({ description: 'Journée à contrôler (n’importe quel instant de la journée, heure du Bénin)' }) @IsDateString() day: string;
}

export class StatementLineDto {
  @IsIn(['charge', 'refund', 'payout']) kind: 'charge' | 'refund' | 'payout';
  @IsString() @MaxLength(100) providerRef: string;
  @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @IsInt() @Min(0) amountXof: number;
  @IsOptional() @IsInt() @Min(0) feeXof?: number;
  @IsIn(['SUCCESS', 'FAILED', 'PENDING']) status: 'SUCCESS' | 'FAILED' | 'PENDING';
  @IsDateString() at: string;
}

export class StatementImportDto {
  @IsDateString() day: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => StatementLineDto) lines: StatementLineDto[];
}

export class ResolveDiscrepancyDto {
  @ApiProperty({ enum: ['RESOLVED', 'IGNORED'] }) @IsIn(['RESOLVED', 'IGNORED']) status: 'RESOLVED' | 'IGNORED';
  @ApiProperty({ description: 'Motif obligatoire : ce qui a été constaté et fait' }) @IsString() @MinLength(10) @MaxLength(1000) note: string;
}
