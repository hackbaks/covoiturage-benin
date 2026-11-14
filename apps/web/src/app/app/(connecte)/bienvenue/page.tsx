import type { Metadata } from 'next';
import { OnboardingForm } from '@/components/onboarding/OnboardingForm';

export const metadata: Metadata = { title: 'Bienvenue', robots: { index: false } };

export default function WelcomePage() {
  return <OnboardingForm />;
}
