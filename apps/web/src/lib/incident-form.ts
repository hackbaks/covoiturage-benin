import type { IncidentCategory } from './api-types';
import { INCIDENT_CATEGORIES } from './labels';

export const MIN_DESCRIPTION = 10;
export const MAX_ATTACHMENTS = 3;

/** Catégorie pré-sélectionnée par l'adresse (?category=…) ; toute valeur inconnue donne « Autre ». */
export const initialCategory = (value: string | undefined): IncidentCategory =>
  INCIDENT_CATEGORIES.some((c) => c.value === value) ? (value as IncidentCategory) : 'OTHER';

export const descriptionError = (description: string): string | null =>
  description.trim().length < MIN_DESCRIPTION ? `Décris ce qui s’est passé (au moins ${MIN_DESCRIPTION} caractères).` : null;

export const shorten = (text: string, max = 120): string => (text.length > max ? `${text.slice(0, max - 3)}…` : text);
