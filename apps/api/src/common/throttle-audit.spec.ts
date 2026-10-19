/**
 * Audit de la limitation de débit (spécification 14.6) : les routes critiques doivent porter un @Throttle serré
 * (authentification, paiement, identité, incidents, dépôts de fichiers, transferts). Un oubli fait échouer le test.
 */
import { AuthController } from '../auth/auth.controller';
import { DriversController } from '../drivers/drivers.controller';
import { IdentityController } from '../identity/identity.controller';
import { PaymentsController } from '../payments/payments.controller';
import { ReplacementController } from '../replacement/replacement.controller';
import { ReservationsController } from '../bookings/reservations.controller';
import { ReviewsController } from '../reviews/reviews.controller';
import { IncidentsController } from '../safety/incidents.controller';
import { UsersController } from '../users/users.controller';
import { VehiclesController } from '../vehicles/vehicles.controller';
import { NotificationsAdminController } from '../notifications/notifications.controller';
import { SearchController } from '../matching/search.controller';
import { TripLifecycleController } from '../trips/trip-lifecycle.controller';
import { TripsController } from '../trips/trips.controller';

const LIMIT = 'THROTTLER:LIMITdefault';
const limitOf = (controller: { prototype: object }, method: string): number | undefined =>
  Reflect.getMetadata(LIMIT, (controller.prototype as Record<string, unknown>)[method] as object);

type Ctor = { prototype: object };
const CRITICAL: [Ctor, string, number][] = [
  [AuthController, 'requestOtp', 5],
  [AuthController, 'verifyOtp', 10],
  [AuthController, 'refresh', 30],
  [PaymentsController, 'process', 10],
  [IdentityController, 'verify', 10],
  [IdentityController, 'uploadUrl', 10],
  [IncidentsController, 'create', 10],
  [IncidentsController, 'uploadUrl', 10],
  [IncidentsController, 'message', 20],
  [DriversController, 'uploadUrl', 10],
  [DriversController, 'registerDocument', 10],
  [DriversController, 'apply', 5],
  [VehiclesController, 'photoUploadUrl', 10],
  [VehiclesController, 'addPhotos', 10],
  [UsersController, 'photoUpload', 10],
  [UsersController, 'remove', 3],
  [ReservationsController, 'modify', 10],
  [ReservationsController, 'cancel', 20],
  [ReplacementController, 'transfer', 10],
  [ReviewsController, 'create', 20],
  [NotificationsAdminController, 'send', 10],
  [TripsController, 'create', 10],
  [TripsController, 'createRecurring', 5],
  [TripLifecycleController, 'publish', 10],
  [SearchController, 'createAlert', 10],
];

describe('limitation de débit des routes critiques', () => {
  it.each(CRITICAL)('%p.%s est limitée à %p requêtes par minute', (controller, method, expected) => {
    expect(limitOf(controller, method)).toBe(expected);
  });

  it('aucune route critique n’est plus permissive que la limite globale (120 par minute)', () => {
    for (const [controller, method] of CRITICAL) expect(limitOf(controller, method)!).toBeLessThanOrEqual(30);
  });
});
