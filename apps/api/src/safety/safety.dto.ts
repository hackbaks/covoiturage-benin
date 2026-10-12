import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

export const REPORT_REASONS = ['SAFETY', 'HARASSMENT', 'DANGEROUS_DRIVING', 'FRAUD', 'NO_SHOW', 'OVERCHARGING', 'OTHER'] as const;

export class CreateReportDto {
  @ApiProperty({ enum: REPORT_REASONS }) @IsIn(REPORT_REASONS as unknown as string[]) reason: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() targetId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() tripId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() bookingId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(1000) details?: string;
}

export class BlockDto {
  @ApiProperty() @IsUUID() userId: string;
}

export class EmergencyDto {
  /** Position facultative (GPS indisponible) : l'alerte est envoyée quand même. Si l'une est fournie, l'autre l'est aussi. */
  @ApiProperty({ required: false }) @ValidateIf((o: EmergencyDto) => o.lat !== undefined || o.lng !== undefined) @Type(() => Number) @IsLatitude() lat?: number;
  @ApiProperty({ required: false }) @ValidateIf((o: EmergencyDto) => o.lat !== undefined || o.lng !== undefined) @Type(() => Number) @IsLongitude() lng?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() tripId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class ShareTripDto {
  @ApiProperty({ required: false, description: 'Nom du proche, pour s’y retrouver' })
  @IsOptional() @IsString() @MaxLength(60) label?: string;
}

export class PositionDto {
  @ApiProperty() @Type(() => Number) @IsLatitude() lat: number;
  @ApiProperty() @Type(() => Number) @IsLongitude() lng: number;
}
