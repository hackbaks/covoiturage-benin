/** Serveur de DÉMONSTRATION (DEMO_MODE=true côté serveur, lu à chaque requête). */
export function demoServer(env: Record<string, string | undefined> = process.env): { on: boolean; code: string | null } {
  const on = env.DEMO_MODE === 'true' || env.DEMO_MODE === '1';
  return { on, code: on && /^\d{6}$/.test(env.DEMO_OTP_CODE ?? '') ? (env.DEMO_OTP_CODE as string) : null };
}
