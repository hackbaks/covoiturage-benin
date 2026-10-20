import { addVehiclePhotos, createVehicle, vehiclePhotoUploadUrl } from '../api';
import type { DocumentType } from '../api/types';
import { uploadImage, type PickedImage } from '../lib/files';
import type { VehicleDraft } from '../lib/input';
import { depositVehicleDocument } from './documents';

export const MAX_VEHICLE_PHOTOS = 5;

export interface PendingDocument {
  type: DocumentType;
  file: PickedImage;
  expiresAt?: Date;
}

export interface NewVehicleInput {
  info: VehicleDraft;
  photos: PickedImage[];
  documents: PendingDocument[];
}

/**
 * Avancement de l'enregistrement. L'objet survit à un échec : en relançant avec le même objet, ce qui est déjà fait
 * (véhicule créé, photos envoyées, pièces déposées) n'est pas refait, donc ni doublon de plaque ni doublon de pièce.
 */
export interface SubmitProgress {
  vehicleId?: string;
  photosAdded: boolean;
  documentsDone: DocumentType[];
}

export const newProgress = (): SubmitProgress => ({ photosAdded: false, documentsDone: [] });

export class StepError extends Error {
  constructor(public readonly step: 'photos' | 'pieces', public readonly cause: unknown, public readonly detail?: string) {
    super(detail ?? 'Étape échouée');
  }
}

/**
 * Crée le véhicule, envoie ses photos, puis dépose ses pièces. Une erreur sur la création est relancée telle quelle ;
 * une erreur ensuite devient une `StepError` (le véhicule existe : il reste à finir cette étape).
 */
export async function submitNewVehicle(input: NewVehicleInput, progress: SubmitProgress): Promise<string> {
  if (!progress.vehicleId) {
    const created = await createVehicle(input.info);
    progress.vehicleId = created.id;
  }
  const id = progress.vehicleId;

  if (!progress.photosAdded && input.photos.length > 0) {
    try {
      const keys: string[] = [];
      for (const file of input.photos) keys.push(await uploadImage(file, (c) => vehiclePhotoUploadUrl(id, c)));
      await addVehiclePhotos(id, keys);
      progress.photosAdded = true;
    } catch (e) {
      throw new StepError('photos', e);
    }
  }

  for (const doc of input.documents) {
    if (progress.documentsDone.includes(doc.type)) continue;
    try {
      await depositVehicleDocument({ vehicleId: id, type: doc.type, file: doc.file, expiresAt: doc.expiresAt });
      progress.documentsDone.push(doc.type);
    } catch (e) {
      throw new StepError('pieces', e);
    }
  }
  return id;
}
