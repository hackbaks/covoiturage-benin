import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { LegalDocument } from '@prisma/client';
import type { Env } from '../config/env';
import { LegalService } from './legal.service';

const KEY = 'legal:required';

/** Exige l'acceptation de ces textes (dans leur version courante) avant d'exécuter la route. À placer après JwtAuthGuard. */
export const RequireLegal = (...documents: LegalDocument[]) => SetMetadata(KEY, documents);

@Injectable()
export class LegalGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly legal: LegalService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.get<LegalDocument[] | undefined>(KEY, context.getHandler());
    if (!required?.length || !this.config.get('LEGAL_ENFORCEMENT', { infer: true })) return true;
    const userId: string | undefined = context.switchToHttp().getRequest().user?.id;
    if (!userId) return false; // protection : ce garde suit toujours l'authentification
    const missing = await this.legal.missing(userId, required);
    if (missing.length) {
      throw new ForbiddenException({ code: 'LEGAL_ACCEPTANCE_REQUIRED', documents: missing, message: 'Veuillez accepter les conditions pour continuer.' });
    }
    return true;
  }
}
