import type { PresignedUpload } from './api-types';
import { uploadToPresigned } from './endpoints';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png'] as const;
export const DOCUMENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
export type DocumentContentType = (typeof DOCUMENT_TYPES)[number];

export type FileCheck<T extends string> = { ok: true; contentType: T } | { ok: false; error: string };

/**
 * Vérification locale avant l'envoi (le stockage impose de toute façon le type et la taille : ceci évite un aller-retour inutile et
 * donne un message clair). Le type vient du navigateur ; une photo HEIC d'iPhone est refusée avec une explication.
 */
export function checkFile<T extends string>(file: Pick<File, 'type' | 'size' | 'name'>, allowed: readonly T[]): FileCheck<T> {
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: 'Fichier trop lourd (5 Mo maximum).' };
  if (file.size === 0) return { ok: false, error: 'Ce fichier est vide.' };
  const type = file.type.toLowerCase();
  if (type === 'image/heic' || type === 'image/heif') return { ok: false, error: 'Format HEIC non accepté : prends la photo en JPEG (Réglages > Appareil photo > Formats > Le plus compatible).' };
  const match = allowed.find((a) => a === type);
  if (!match) return { ok: false, error: allowed.includes('application/pdf' as T) ? 'Format non accepté : choisis une image JPEG, PNG ou un PDF.' : 'Format non accepté : choisis une image JPEG ou PNG.' };
  return { ok: true, contentType: match };
}

/** Vérifie le fichier, demande l'autorisation d'envoi, l'envoie au stockage et renvoie la clé de stockage. */
export async function uploadFile<T extends string>(
  file: File,
  allowed: readonly T[],
  slot: (contentType: T) => Promise<PresignedUpload>,
  send: typeof uploadToPresigned = uploadToPresigned,
): Promise<string> {
  const check = checkFile(file, allowed);
  if (!check.ok) throw new Error(check.error);
  const upload = await slot(check.contentType);
  await send(upload, file);
  return upload.key;
}

/** Message affichable : une erreur locale (Error simple) reste telle quelle. */
export const isLocalError = (e: unknown): e is Error => e instanceof Error && e.name === 'Error';
