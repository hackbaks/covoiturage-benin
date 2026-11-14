'use client';

import { Chips, TextField } from '@/components/ui/controls';
import { Body } from '@/components/ui/kit';

export interface VehicleValues {
  plate: string;
  brand: string;
  model: string;
  color: string;
  seats: number;
}

interface VehicleFieldsProps {
  values: VehicleValues;
  onChange: (patch: Partial<VehicleValues>) => void;
  /** Plaque figée (véhicule vérifié). */
  plateLocked?: boolean;
  /** Exemples de saisie (création) ou non (modification). */
  placeholders?: boolean;
}

/** Champs d'un véhicule, communs à la création et à la modification (mêmes champs et textes que le mobile). */
export function VehicleFields({ values, onChange, plateLocked, placeholders }: VehicleFieldsProps) {
  return (
    <>
      <TextField
        label="Plaque d’immatriculation"
        value={values.plate}
        onChange={(e) => onChange({ plate: e.target.value.toUpperCase() })}
        autoCapitalize="characters"
        maxLength={15}
        readOnly={plateLocked}
        hint={plateLocked ? 'La plaque d’un véhicule vérifié ne peut plus être modifiée : enregistre un nouveau véhicule.' : undefined}
      />
      <TextField label="Marque" value={values.brand} onChange={(e) => onChange({ brand: e.target.value })} maxLength={40} placeholder={placeholders ? 'Toyota' : undefined} />
      <TextField label="Modèle" value={values.model} onChange={(e) => onChange({ model: e.target.value })} maxLength={40} placeholder={placeholders ? 'Corolla' : undefined} />
      <TextField label="Couleur" value={values.color} onChange={(e) => onChange({ color: e.target.value })} maxLength={30} placeholder={placeholders ? 'Gris' : undefined} />
      <Body>Places passagers (sans le conducteur)</Body>
      <Chips options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={values.seats} onChange={(seats) => onChange({ seats })} label="Places passagers" />
    </>
  );
}
