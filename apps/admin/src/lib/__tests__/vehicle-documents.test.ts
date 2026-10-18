import { describe, expect, it } from 'vitest';
import { DOCUMENT_LABELS, label } from '../format';

describe('justificatifs de véhicule', () => {
  it('affiche carte grise, assurance et contrôle technique en français', () => {
    expect(label(DOCUMENT_LABELS, 'VEHICLE_REGISTRATION')).toBe('Carte grise');
    expect(label(DOCUMENT_LABELS, 'INSURANCE')).toBe('Assurance');
    expect(label(DOCUMENT_LABELS, 'TECHNICAL_INSPECTION')).toBe('Contrôle technique');
  });
});
