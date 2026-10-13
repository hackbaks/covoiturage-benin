import { ApiProperty } from '@nestjs/swagger';
import { DocumentType } from '@prisma/client';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { IDENTITY_DOCUMENT_TYPES, IDENTITY_UPLOAD_TYPES } from './identity.rules';

export class IdentityUploadUrlDto {
  @ApiProperty({ enum: IDENTITY_UPLOAD_TYPES })
  @IsIn(IDENTITY_UPLOAD_TYPES as unknown as string[], { message: 'Format accepté : JPEG, PNG ou PDF' })
  contentType: string;
}

export class SubmitIdentityDto {
  @ApiProperty({ enum: IDENTITY_DOCUMENT_TYPES })
  @IsIn(IDENTITY_DOCUMENT_TYPES as unknown as string[], { message: 'Pièce acceptée : carte nationale, passeport ou autre pièce officielle' })
  documentType: DocumentType;

  @ApiProperty({ description: 'Clé renvoyée par /identity/upload-url' })
  @IsString()
  @MaxLength(200)
  storageKey: string;
}

export class RejectIdentityDto {
  @ApiProperty({ description: 'Motif du refus, communiqué à la personne' })
  @IsString()
  @MinLength(3, { message: 'Un motif est obligatoire' })
  @MaxLength(500)
  reason: string;
}
