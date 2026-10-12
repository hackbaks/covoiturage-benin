import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty() @IsUUID() tripId: string;
  @ApiProperty({ required: false, default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(4) seats?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(120) pickupLabel?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(120) dropoffLabel?: string;
}

export class RejectBookingDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(200) reason?: string;
}
