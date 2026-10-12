import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';


export class CreateReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) rating: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(5) punctuality?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(5) respect?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(5) communication?: number;
  @ApiProperty({ required: false, description: 'Conducteur uniquement' }) @IsOptional() @IsInt() @Min(1) @Max(5) driving?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

export class ModerateReviewDto {
  @IsBoolean() approve: boolean;
}

export class ReportReviewDto {
  @IsString() @MaxLength(300) reason: string;
}
