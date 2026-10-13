import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsLatitude, IsLongitude, IsOptional, IsString, MaxLength } from 'class-validator';

/** Listes fermées : toute autre valeur est refusée (la validation globale interdit aussi les champs inconnus). */
export const MUSIC_VALUES = ['NONE', 'LOW', 'ANY'] as const;
export const LUGGAGE_VALUES = ['NONE', 'SMALL', 'LARGE'] as const;
export const CONVERSATION_VALUES = ['QUIET', 'CHAT', 'ANY'] as const;
export const MAX_WAYPOINTS = 5;

export class TripPreferencesDto {
  @ApiProperty({ required: false, description: 'Fumeurs acceptés' }) @IsOptional() @IsBoolean() smoking?: boolean;
  @ApiProperty({ required: false, enum: MUSIC_VALUES }) @IsOptional() @IsIn(MUSIC_VALUES) music?: (typeof MUSIC_VALUES)[number];
  @ApiProperty({ required: false, description: 'Animaux acceptés' }) @IsOptional() @IsBoolean() pets?: boolean;
  @ApiProperty({ required: false, enum: LUGGAGE_VALUES }) @IsOptional() @IsIn(LUGGAGE_VALUES) luggage?: (typeof LUGGAGE_VALUES)[number];
  @ApiProperty({ required: false, enum: CONVERSATION_VALUES }) @IsOptional() @IsIn(CONVERSATION_VALUES) conversation?: (typeof CONVERSATION_VALUES)[number];
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() airConditioning?: boolean;
}

/** Étape intermédiaire libre (arrêt prévu). */
export class WaypointDto {
  @ApiProperty() @IsString() @MaxLength(120) label: string;
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
}

/** Copie nettoyée : seules les clés connues et définies sont conservées. */
export function cleanPreferences(p: TripPreferencesDto | undefined | null): Record<string, unknown> | null {
  if (!p) return null;
  const entries = Object.entries(p).filter(([, v]) => v !== undefined);
  return entries.length ? Object.fromEntries(entries) : null;
}
