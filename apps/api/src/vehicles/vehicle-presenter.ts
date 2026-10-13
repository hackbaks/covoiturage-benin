import { Prisma } from '@prisma/client';
import type { StorageService } from '../storage/storage.service';
import { VEHICLE_LINK_TTL_SECONDS, VEHICLE_PHOTO_MAX } from './vehicles.rules';

/** Champs du véhicule lus pour l'annonce d'un trajet ou un résultat de recherche (plaque comprise, masquée ensuite). */
export const TRIP_VEHICLE_SELECT = {
  id: true,
  brand: true,
  model: true,
  color: true,
  plate: true,
  seats: true,
  verification: true,
  photos: { orderBy: { position: 'asc' }, take: VEHICLE_PHOTO_MAX, select: { storageKey: true } },
} satisfies Prisma.VehicleSelect;

export type TripVehicleRow = Prisma.VehicleGetPayload<{ select: typeof TRIP_VEHICLE_SELECT }>;

/**
 * Véhicule tel que montré dans une annonce : badge « Véhicule vérifié », photos en liens signés courts,
 * plaque uniquement pour le conducteur et les passagers acceptés. Sans stockage disponible, aucune photo n'est exposée.
 */
export async function presentTripVehicle(storage: Pick<StorageService, 'downloadUrl'> | undefined, vehicle: TripVehicleRow, showPlate: boolean) {
  const { photos, verification, plate, ...rest } = vehicle;
  const urls = storage ? await Promise.all(photos.map((p) => storage.downloadUrl(p.storageKey, VEHICLE_LINK_TTL_SECONDS))) : [];
  return {
    ...rest,
    ...(showPlate ? { plate } : {}),
    verified: verification === 'VERIFIED',
    photos: urls,
  };
}
