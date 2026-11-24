import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CONTACT_TOPICS, ContactService, type ContactTopic } from './contact.service';

class ContactDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsString() @MinLength(3) @MaxLength(120) contact: string;
  @IsIn(CONTACT_TOPICS as unknown as string[]) topic: ContactTopic;
  @IsString() @MinLength(10) @MaxLength(2000) message: string;
  /** Champ piège : invisible pour une personne, rempli par un robot. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

@ApiTags('contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  /** Public (visiteur du site) : 5 messages par heure et par adresse IP. Un robot qui remplit le champ piège reçoit un succès sans envoi. */
  @Post()
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  async send(@Body() dto: ContactDto) {
    if (dto.website) return { sent: true };
    await this.contact.send(dto);
    return { sent: true };
  }
}
