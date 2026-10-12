import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LegalDocument } from '@prisma/client';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { DRIVER_DOCUMENTS, LEGAL_TEXTS, LEGAL_VERSIONS, MEMBER_DOCUMENTS } from './legal.constants';

export interface AcceptanceRow {
  document: LegalDocument;
  version: string;
  acceptedAt: Date;
}

export interface LegalStatus {
  documents: { document: LegalDocument; version: string; accepted: boolean; acceptedAt: Date | null }[];
  /** Conditions et confidentialité acceptées dans leur version courante : condition pour utiliser le service. */
  memberUpToDate: boolean;
  /** Idem avec la charte du conducteur : condition pour devenir conducteur et publier. */
  driverUpToDate: boolean;
}

/** Calcul pur : une acceptation ne vaut que pour la version courante du texte. */
export function computeStatus(rows: AcceptanceRow[], versions: Record<LegalDocument, string> = LEGAL_VERSIONS): LegalStatus {
  const documents = (Object.keys(versions) as LegalDocument[]).map((document) => {
    const version = versions[document];
    const row = rows.find((r) => r.document === document && r.version === version);
    return { document, version, accepted: !!row, acceptedAt: row?.acceptedAt ?? null };
  });
  const ok = (docs: LegalDocument[]) => docs.every((d) => documents.find((x) => x.document === d)?.accepted);
  return { documents, memberUpToDate: ok(MEMBER_DOCUMENTS), driverUpToDate: ok(DRIVER_DOCUMENTS) };
}

export function missingDocuments(status: LegalStatus, required: LegalDocument[]): LegalDocument[] {
  return required.filter((d) => !status.documents.find((x) => x.document === d)?.accepted);
}

@Injectable()
export class LegalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Textes courants, avec leur version et un indicateur « provisoire » tant que l'avocat ne les a pas validés. */
  texts() {
    const validated = this.config.get('LEGAL_TEXTS_VALIDATED', { infer: true }) === true;
    return Object.values(LEGAL_TEXTS).map((t) => ({ ...t, version: LEGAL_VERSIONS[t.document], validated }));
  }

  async status(userId: string): Promise<LegalStatus> {
    const rows = await this.prisma.legalAcceptance.findMany({ where: { userId }, select: { document: true, version: true, acceptedAt: true } });
    return computeStatus(rows);
  }

  /** Enregistre l'acceptation d'une version. Refuse une version périmée : la personne doit lire le texte à jour. */
  async accept(userId: string, document: LegalDocument, version: string): Promise<LegalStatus> {
    if (version !== LEGAL_VERSIONS[document]) {
      throw new ConflictException({ code: 'LEGAL_VERSION_OUTDATED', message: 'Ce texte a été mis à jour : relisez-le avant de l’accepter.' });
    }
    await this.prisma.legalAcceptance.createMany({ data: [{ userId, document, version }], skipDuplicates: true });
    // La politique de confidentialité tient lieu de consentement initial (champ conservé pour la compatibilité).
    if (document === 'PRIVACY') await this.prisma.user.updateMany({ where: { id: userId, consentAt: null }, data: { consentAt: new Date() } });
    return this.status(userId);
  }

  async missing(userId: string, required: LegalDocument[]): Promise<LegalDocument[]> {
    return missingDocuments(await this.status(userId), required);
  }
}
