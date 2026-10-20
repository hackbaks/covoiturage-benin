import type { DriverForVehicles, VehicleEligibilityView } from '../api/stage8-vehicles';
import type { Vehicle } from '../api/types';
import { isDriverBlocked } from '../lib/driver-status';
import { DEFAULT_VEHICLE_REQUIREMENTS, vehicleIssues, vehicleState, type VehicleIssue, type VehicleState } from './state';

export interface VehicleView {
  vehicle: Vehicle;
  state: VehicleState;
  issues: VehicleIssue[];
  eligibility?: VehicleEligibilityView;
}

/** État de chaque véhicule du conducteur, à partir de `GET /drivers/me` (pièces rattachées, politique du pays, éligibilité). */
export function buildVehicleViews(driver: DriverForVehicles, now: Date = new Date()): VehicleView[] {
  const req = driver.requiredDocuments ?? DEFAULT_VEHICLE_REQUIREMENTS;
  const blocked = isDriverBlocked(driver.status);
  return driver.vehicles.map((vehicle) => {
    const issues = vehicleIssues(vehicle.id, driver.documents, req, now);
    const eligibility = driver.eligibility.vehicles?.find((e) => e.vehicleId === vehicle.id);
    return { vehicle, issues, eligibility, state: vehicleState({ vehicle, driverBlocked: blocked, issues, eligibility }) };
  });
}
