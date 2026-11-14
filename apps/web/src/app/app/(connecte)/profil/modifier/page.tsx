import type { Metadata } from 'next';
import { EditProfileForm } from '@/components/profile/EditProfileForm';

export const metadata: Metadata = { title: 'Modifier mon profil', robots: { index: false } };

export default function EditProfilePage() {
  return <EditProfileForm />;
}
