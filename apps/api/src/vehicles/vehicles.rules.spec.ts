import { VehicleVerification } from '@prisma/client';
import { vehicleUsabilityIssue } from '../drivers/eligibility';
import { VehicleSnapshot, normalizePlate, planVehicleUpdate, vehiclePhotoPrefix } from './vehicles.rules';

const base = (verification: VehicleVerification): VehicleSnapshot => ({
  plate: 'AB 1234 RB',
  brand: 'Toyota',
  model: 'Yaris',
  color: 'Blanc',
  seats: 4,
  active: true,
  verification,
});

describe('normalizePlate', () => {
  it('met en majuscules et uniformise les séparateurs', () => {
    expect(normalizePlate(' ab-1234   rb ')).toBe('AB 1234 RB');
  });
});

describe('vehiclePhotoPrefix', () => {
  it('isole les photos par conducteur et par véhicule', () => {
    expect(vehiclePhotoPrefix('u1', 'v1')).toBe('vehicles/u1/v1/');
  });
});

describe('planVehicleUpdate', () => {
  it('ignore les champs inchangés (plaque comparée après normalisation)', () => {
    const plan = planVehicleUpdate(base('VERIFIED'), { plate: 'ab-1234-rb', brand: 'Toyota' });
    expect(plan.changes).toEqual({});
    expect(plan.error).toBeNull();
    expect(plan.resetsVerification).toBe(false);
  });

  it('interdit de changer la plaque d’un véhicule vérifié', () => {
    const plan = planVehicleUpdate(base('VERIFIED'), { plate: 'ZZ 9999 ZZ' });
    expect(plan.error).toContain('plaque');
  });

  it('autorise de corriger la plaque d’un véhicule en attente ou refusé', () => {
    expect(planVehicleUpdate(base('PENDING'), { plate: 'ZZ 9999 ZZ' }).error).toBeNull();
    const rejected = planVehicleUpdate(base('REJECTED'), { plate: 'zz 9999 zz' });
    expect(rejected.error).toBeNull();
    expect(rejected.data.plate).toBe('ZZ 9999 ZZ');
    expect(rejected.resetsVerification).toBe(true);
  });

  it('remet en attente un véhicule vérifié dont la marque, le modèle ou la couleur changent', () => {
    for (const patch of [{ brand: 'Kia' }, { model: 'Corolla' }, { color: 'Rouge' }]) {
      expect(planVehicleUpdate(base('VERIFIED'), patch).resetsVerification).toBe(true);
    }
  });

  it('ne remet pas en attente pour les places ou l’activation', () => {
    const plan = planVehicleUpdate(base('VERIFIED'), { seats: 3, active: false });
    expect(plan.resetsVerification).toBe(false);
    expect(plan.changes).toEqual({ seats: { from: 4, to: 3 }, active: { from: true, to: false } });
  });

  it('ne remet pas en attente un véhicule déjà en attente', () => {
    expect(planVehicleUpdate(base('PENDING'), { brand: 'Kia' }).resetsVerification).toBe(false);
  });
});

describe('vehicleUsabilityIssue', () => {
  it('refuse toujours un véhicule désactivé', () => {
    expect(vehicleUsabilityIssue({ active: false, verification: 'VERIFIED' }, false)).toContain('pas actif');
  });
  it('n’exige la vérification que si le paramètre est actif', () => {
    expect(vehicleUsabilityIssue({ active: true, verification: 'PENDING' }, false)).toBeNull();
    expect(vehicleUsabilityIssue({ active: true, verification: 'PENDING' }, true)).toContain('vérifié');
    expect(vehicleUsabilityIssue({ active: true, verification: 'REJECTED' }, true)).toContain('vérifié');
    expect(vehicleUsabilityIssue({ active: true, verification: 'VERIFIED' }, true)).toBeNull();
  });
});
