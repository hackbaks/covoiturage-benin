import * as ImagePicker from 'expo-image-picker';
import { uploadToPresigned } from '../api';
import type { PresignedUpload } from '../api/types';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface PickedImage {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png';
  name: string;
  size?: number;
}

/** Choisit une photo (appareil photo ou galerie). `null` si l'utilisateur annule ; lève une erreur lisible si la permission est refusée. */
export async function pickImage(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error("Autorise l'accès dans les réglages pour ajouter cette photo.");
  const r = await (source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 0.7 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const png = a.mimeType === 'image/png';
  return { uri: a.uri, mimeType: png ? 'image/png' : 'image/jpeg', name: a.fileName || (png ? 'photo.png' : 'photo.jpg'), size: a.fileSize };
}

/** Vérifie la taille, demande l'autorisation d'envoi, envoie le fichier et renvoie la clé de stockage. */
export async function uploadImage(file: PickedImage, slot: (contentType: PickedImage['mimeType']) => Promise<PresignedUpload & { key: string }>): Promise<string> {
  if (file.size && file.size > MAX_IMAGE_BYTES) throw new Error('Fichier trop lourd (5 Mo maximum).');
  const upload = await slot(file.mimeType);
  await uploadToPresigned(upload, file);
  return upload.key;
}

/** Message d'erreur affichable : un message local (Error simple) reste tel quel, sinon on laisse l'appelant le traduire. */
export const isLocalError = (e: unknown): e is Error => e instanceof Error && !('isAxiosError' in e);
