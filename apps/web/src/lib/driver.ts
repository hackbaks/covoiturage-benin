import type { DocumentType } from './api-types';

/** Pièces obligatoires et facultatives du dossier conducteur (mêmes que le mobile). */
export const REQUIRED_DOCUMENTS: DocumentType[] = ['ID_CARD', 'DRIVING_LICENSE'];
export const OPTIONAL_DOCUMENTS: DocumentType[] = ['VEHICLE_REGISTRATION', 'INSURANCE'];
