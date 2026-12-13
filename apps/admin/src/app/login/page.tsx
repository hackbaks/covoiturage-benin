import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { DemoLoginHint } from '@/components/DemoRibbon';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { BRAND_NAME, BRAND_SLOGAN, BRAND_TAGLINE } from '@/lib/brand';
import { LOGIN_PHONE_COOKIE } from '@/lib/session';
import { changeNumber, requestCode, verifyCode } from './actions';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage() {
  const jar = await cookies();
  const phone = jar.get(LOGIN_PHONE_COOKIE)?.value;
  const masked = phone ? `${phone.slice(0, 4)} ••• ••${phone.slice(-2)}` : '';

  return (
    <main className="login">
      <header className="login__brand">
        <h1 className="login__name">
          {BRAND_NAME} <span className="login__console">Console</span>
        </h1>
        <p className="login__slogan">{BRAND_SLOGAN}</p>
        <p className="muted">{BRAND_TAGLINE}</p>
      </header>
      <p className="muted">Accès réservé à l’équipe d’administration.</p>
      <Flash />
      <section className="card">
        {!phone ? (
          <form action={requestCode} className="stack">
            <label>
              Numéro de téléphone
              <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+22901XXXXXXXX" required autoFocus />
            </label>
            <SubmitButton variant="primary">Recevoir mon code</SubmitButton>
          </form>
        ) : (
          <>
            <form action={verifyCode} className="stack">
              <p>
                Un code à 6 chiffres a été envoyé au <strong>{masked}</strong>.
              </p>
              <label>
                Code reçu par SMS
                <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
              </label>
              <SubmitButton variant="primary" pendingText="Vérification…">Se connecter</SubmitButton>
            </form>
            <form action={changeNumber} style={{ marginTop: '.75rem' }}>
              <SubmitButton>Changer de numéro</SubmitButton>
            </form>
          </>
        )}
      </section>
      <DemoLoginHint />
    </main>
  );
}
