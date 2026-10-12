import { cookies } from 'next/headers';
import { decodeFlash, FLASH_COOKIE } from '@/lib/flash';
import { FlashView } from './FlashView';

/** Message posé par la dernière action. La clé force un nouvel affichage pour chaque nouveau message. */
export async function Flash() {
  const flash = decodeFlash((await cookies()).get(FLASH_COOKIE)?.value);
  if (!flash) return null;
  return <FlashView key={flash.id ?? flash.text} type={flash.type} text={flash.text} />;
}
