/**
 * Serveur de DÉMONSTRATION (DEMO_MODE=true côté serveur, lu à chaque requête : aucune reconstruction nécessaire).
 * Distinct de lib/demo.ts (bannière des données d'exemple du site, décidée à la construction).
 */
export interface DemoServer {
  on: boolean;
  /** Code de connexion fixe des comptes de test, affiché sur l'écran de connexion (public par construction en démonstration). */
  code: string | null;
  /** Vrai si DEMO_OTP_PHONES vaut « * » : tout numéro peut créer son compte de test avec le code fixe. */
  anyNumber: boolean;
}

export const DEMO_ACCOUNTS = [
  { name: 'Awa', role: 'passagère', phone: '+22901000002' },
  { name: 'Kofi', role: 'conducteur', phone: '+22901000001' },
] as const;

export function demoServer(env: Record<string, string | undefined> = process.env): DemoServer {
  const on = env.DEMO_MODE === 'true' || env.DEMO_MODE === '1';
  const code = on && /^\d{6}$/.test(env.DEMO_OTP_CODE ?? '') ? (env.DEMO_OTP_CODE as string) : null;
  const anyNumber = on && code !== null && (env.DEMO_OTP_PHONES ?? '').split(',').map((p) => p.trim()).includes('*');
  return { on, code, anyNumber };
}
