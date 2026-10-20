import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

export interface PickedDocument {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  name: string;
  size?: number;
}

/** Erreur de permission refusée : l'écran propose alors d'ouvrir les réglages. */
export class PermissionDenied extends Error {}

/** Choisit une photo (appareil ou galerie) ou un PDF. `null` si l'utilisateur annule. */
export async function pickDocument(source: 'camera' | 'library' | 'pdf'): Promise<PickedDocument | null> {
  if (source === 'pdf') {
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    return a ? { uri: a.uri, mimeType: 'application/pdf', name: a.name || 'document.pdf', size: a.size } : null;
  }
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new PermissionDenied(source === 'camera' ? 'L’accès à l’appareil photo est refusé.' : 'L’accès aux photos est refusé.');
  const r = await (source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 0.7 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const png = a.mimeType === 'image/png';
  return { uri: a.uri, mimeType: png ? 'image/png' : 'image/jpeg', name: a.fileName || (png ? 'document.png' : 'document.jpg'), size: a.fileSize };
}
