import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty() @IsUUID() tripId: string;
  @ApiProperty({ required: false, default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(4) seats?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(120) pickupLabel?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(120) dropoffLabel?: string;
}

export class RejectBookingDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

/** Moyen de paiement du complément : fourni seulement quand le passager accepte de payer la différence. */
export class TopUpDto {
  @ApiProperty({ enum: ['MTN_MOMO', 'MOOV_MONEY', 'ORANGE_MONEY'] }) @IsIn(['MTN_MOMO', 'MOOV_MONEY', 'ORANGE_MONEY']) method: string;
  @ApiProperty() @Matches(/^\+?[0-9 .-]{8,20}$/, { message: 'Numéro de téléphone invalide' }) phone: string;
}

export class ModifyBookingDto {
  @ApiProperty({ minimum: 1, maximum: 4 }) @IsInt() @Min(1) @Max(4) seats: number;
  @ApiProperty({ required: false, description: 'Consentement à un complément de paiement (avec l’en-tête Idempotency-Key)' })
  @IsOptional() @ValidateNested() @Type(() => TopUpDto) topUp?: TopUpDto;
}
