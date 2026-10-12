/** Adresse de l'API (serveur uniquement). Séparée de `api.ts` pour pouvoir servir aussi le middleware. */
export const API_URL = process.env.API_URL ?? 'http://localhost:3000/api/v1';
