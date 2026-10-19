/** Nombre d'octets lus au début d'un objet pour en vérifier la signature (JPEG : 3, PNG : 4, PDF : 5). */
export const SIGNATURE_BYTES = 12;

export type DetectedType = 'image/jpeg' | 'image/png' | 'application/pdf';

const MIME_BY_EXTENSION: Readonly<Record<string, DetectedType>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
};

const startsWith = (data: Uint8Array, prefix: readonly number[]) =>
  data.length >= prefix.length && prefix.every((b, i) => data[i] === b);

/**
 * Type réel d'un fichier d'après ses premiers octets, ou null s'il n'est ni JPEG, ni PNG, ni PDF.
 * Le type annoncé par le client (Content-Type) ne suffit pas : il peut être falsifié.
 */
export function detectFileType(head: Uint8Array): DetectedType | null {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'; // %PDF-
  return null;
}

export const extensionOf = (key: string): string => {
  const dot = key.lastIndexOf('.');
  return dot < 0 ? '' : key.slice(dot + 1).toLowerCase();
};

/** Type MIME imposé à la lecture, déduit de l'extension de la clé (jamais d'un en-tête fourni par l'utilisateur). */
export const mimeForKey = (key: string): string => MIME_BY_EXTENSION[extensionOf(key)] ?? 'application/octet-stream';

/** En-tête Content-Disposition imposé : téléchargement, avec un nom neutre qui ne révèle rien du dossier. */
export const contentDisposition = (key: string): string => {
  const ext = extensionOf(key);
  return `attachment; filename="document.${MIME_BY_EXTENSION[ext] ? ext : 'bin'}"`;
};
