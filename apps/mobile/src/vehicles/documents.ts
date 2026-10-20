import { documentUploadUrl, registerDocument } from '../api';
import type { DocumentType } from '../api/types';
import { uploadImage, type PickedImage } from '../lib/files';

const DAY_MS = 86_400_000;

/**
 * « JJ/MM/AAAA » (ou avec des tirets / points) vers une date. `null` si le texte n'est pas une vraie date.
 * La pièce est valable toute la journée indiquée : on retient 23:59 à Cotonou (UTC+1, sans heure d'été).
 */
export function parseExpiry(text: string): Date | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 22, 59, 59));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

/** Message d'erreur pour la date d'expiration saisie, ou `null` si elle est correcte. */
export function expiryError(text: string, required: boolean, now: Date = new Date()): string | null {
  if (!text.trim()) return required ? 'Indique la date d’expiration (JJ/MM/AAAA).' : null;
  const d = parseExpiry(text);
  if (!d) return 'Date invalide : écris-la au format JJ/MM/AAAA.';
  if (d.getTime() <= now.getTime()) return 'Cette date est déjà passée : dépose une pièce encore valable.';
  if (d.getTime() - now.getTime() > 40 * 365 * DAY_MS) return 'Date trop lointaine : vérifie l’année.';
  return null;
}

/** Envoie la photo de la pièce puis l'enregistre sur le véhicule (`vehicleId`). Renvoie ce que l'API renvoie. */
export async function depositVehicleDocument(input: { vehicleId: string; type: DocumentType; file: PickedImage; expiresAt?: Date }): Promise<unknown> {
  const storageKey = await uploadImage(input.file, (contentType) => documentUploadUrl(contentType));
  return registerDocument({ type: input.type, storageKey, vehicleId: input.vehicleId, expiresAt: input.expiresAt?.toISOString() });
}
