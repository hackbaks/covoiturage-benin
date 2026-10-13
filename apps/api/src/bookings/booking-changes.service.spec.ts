import { BookingChangesService, SeatsChange } from './booking-changes.service';

const change: SeatsChange = {
  bookingId: 'b', tripId: 't', passengerId: 'p', driverId: 'd', fromSeats: 1, toSeats: 2, fareXof: 1000, priceDeltaXof: 1000, paymentId: null,
};
const service = () => new BookingChangesService({} as never, {} as never, {} as never);

describe('onSeatsChanged (point d’extension)', () => {
  it('sans gestionnaire, rien n’est pris en charge', async () => {
    expect(await service().onSeatsChanged(change)).toEqual({ handled: false, detail: {} });
  });

  it('appelle chaque gestionnaire dans l’ordre et fusionne leurs détails', async () => {
    const s = service();
    const calls: string[] = [];
    s.registerSeatsChangedHandler(async (c) => {
      calls.push(`a:${c.toSeats}`);
      return { handled: false, detail: { a: 1 } };
    });
    s.registerSeatsChangedHandler(async () => {
      calls.push('b');
      return { handled: true, detail: { refundXof: 0 } };
    });
    s.registerSeatsChangedHandler(async () => undefined);
    expect(await s.onSeatsChanged(change)).toEqual({ handled: true, detail: { a: 1, refundXof: 0 } });
    expect(calls).toEqual(['a:2', 'b']);
  });

  it('propage l’échec d’un gestionnaire', async () => {
    const s = service();
    s.registerSeatsChangedHandler(async () => {
      throw new Error('débit refusé');
    });
    await expect(s.onSeatsChanged(change)).rejects.toThrow('débit refusé');
  });
});
