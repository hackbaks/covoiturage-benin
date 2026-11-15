/**
 * Client HTTP minimal de FedaPay (https://docs.fedapay.com). Sans dépendance : `fetch` est injectable pour les tests.
 * Contrat relevé dans la documentation et dans le code du SDK officiel `fedapay` (Node.js) :
 * - URLs : https://sandbox-api.fedapay.com/v1 (essais) et https://api.fedapay.com/v1 (réel) ;
 * - authentification : `Authorization: Bearer <clé secrète>` ;
 * - les réponses d'objets sont enveloppées par type : { "v1/transaction": { … } }, { "v1/payout": { … } },
 *   { "v1/payouts": [ … ] } pour le démarrage d'un dépôt ; le jeton de paiement est renvoyé à plat { token, url }.
 * Aucune clé, aucun numéro de téléphone ni corps de réponse n'est jamais placé dans un message d'erreur ou un journal.
 */
export type FedaPayEnvironment = 'sandbox' | 'live';

export const FEDAPAY_BASE_URLS: Record<FedaPayEnvironment, string> = {
  sandbox: 'https://sandbox-api.fedapay.com/v1',
  live: 'https://api.fedapay.com/v1',
};

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Réponse HTTP d'erreur de FedaPay : la requête a été reçue et REFUSÉE (4xx), ou le service est en panne (5xx). */
export class FedaPayHttpError extends Error {
  constructor(readonly status: number, readonly method: string, readonly path: string) {
    super(`FedaPay ${method} ${path.replace(/\/\d+/g, '/:id')} : HTTP ${status}`);
    this.name = 'FedaPayHttpError';
  }
  /** Refus définitif de la requête (erreur de validation, d'authentification…) : rejouer ne changera rien. */
  get isRejection(): boolean {
    return this.status >= 400 && this.status < 500 && this.status !== 408 && this.status !== 429;
  }
}

export class FedaPayClient {
  constructor(
    private readonly secretKey: string,
    private readonly environment: FedaPayEnvironment,
    private readonly doFetch: FetchLike = fetch as unknown as FetchLike,
    private readonly timeoutMs = 15_000,
  ) {}

  /** Envoie la requête et renvoie le JSON. Panne réseau ou délai dépassé : l'erreur remonte (résultat INCONNU). */
  async request<T = Record<string, unknown>>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.doFetch(`${FEDAPAY_BASE_URLS[this.environment]}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/json', 'User-Agent': 'covoiturage-benin-api' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      if (!res.ok) throw new FedaPayHttpError(res.status, method, path);
      return (await res.json()) as T;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new Error(`FedaPay ${method} ${path.replace(/\/\d+/g, '/:id')} : pas de réponse en ${this.timeoutMs} ms`);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Extrait l'objet d'une réponse enveloppée { "v1/<nom>": { … } } (ou { "v1/<nom>s": [ … ] }). */
export function unwrap<T = Record<string, unknown>>(response: unknown, name: 'transaction' | 'payout'): T | null {
  if (!response || typeof response !== 'object') return null;
  const r = response as Record<string, unknown>;
  const single = r[`v1/${name}`];
  if (single && typeof single === 'object' && !Array.isArray(single)) return single as T;
  const list = r[`v1/${name}s`];
  if (Array.isArray(list) && list[0] && typeof list[0] === 'object') return list[0] as T;
  return null;
}
