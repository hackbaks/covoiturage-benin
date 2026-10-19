import { GetObjectCommand } from '@aws-sdk/client-s3';
import { StorageService } from './storage.service';

const config: any = { get: (k: string) => ({ S3_BUCKET: 'b', S3_REGION: 'r', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', S3_FORCE_PATH_STYLE: true, S3_ENDPOINT: 'http://localhost:9000' })[k] };

/** Stockage dont le client S3 est remplacé : HEAD renvoie `meta`, GET (plage) renvoie `bytes`. */
function build(meta: { size: number; type?: string } | null, bytes?: Uint8Array | 'erreur') {
  const service = new StorageService(config);
  const send = jest.fn(async (cmd: any) => {
    if (cmd.constructor.name === 'HeadObjectCommand') {
      if (!meta) throw new Error('NotFound');
      return { ContentLength: meta.size, ContentType: meta.type };
    }
    if (bytes === 'erreur' || !bytes) throw new Error('boom');
    return { Body: { transformToByteArray: async () => bytes } };
  });
  (service as any).s3 = { send };
  return { service, send };
}

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ');
const HTML = Buffer.from('<html><script>alert(1)</script></html>');

describe('StorageService.headValidated : contrôle des octets réels', () => {
  it('accepte un JPEG, un PNG et un PDF dont la signature correspond au type annoncé', async () => {
    expect(await build({ size: 10, type: 'image/jpeg' }, JPEG).service.headValidated('k.jpg')).toBe(true);
    expect(await build({ size: 10, type: 'image/png' }, PNG).service.headValidated('k.png')).toBe(true);
    expect(await build({ size: 10, type: 'application/pdf' }, PDF).service.headValidated('k.pdf')).toBe(true);
  });

  it('lit seulement les 12 premiers octets (requête à plage)', async () => {
    const { service, send } = build({ size: 10, type: 'image/jpeg' }, JPEG);
    await service.headValidated('k.jpg');
    const get = send.mock.calls.map(([c]) => c).find((c: any) => c instanceof GetObjectCommand) as GetObjectCommand;
    expect(get.input.Range).toBe('bytes=0-11');
  });

  it('refuse du HTML envoyé avec un Content-Type d’image', async () => {
    expect(await build({ size: 40, type: 'image/jpeg' }, HTML).service.headValidated('k.jpg')).toBe(false);
  });

  it('refuse un PDF envoyé sous un type image (type annoncé et octets incohérents)', async () => {
    expect(await build({ size: 10, type: 'image/png' }, PDF).service.headValidated('k.png')).toBe(false);
  });

  it('refuse un PDF quand seules les images sont autorisées (photo de profil, véhicule)', async () => {
    expect(await build({ size: 10, type: 'application/pdf' }, PDF).service.headValidated('k.pdf', ['image/jpeg', 'image/png'])).toBe(false);
  });

  it('refuse si la lecture des octets échoue ou si le fichier est absent, vide ou trop gros', async () => {
    expect(await build({ size: 10, type: 'image/jpeg' }, 'erreur').service.headValidated('k.jpg')).toBe(false);
    expect(await build(null, JPEG).service.headValidated('k.jpg')).toBe(false);
    expect(await build({ size: 0, type: 'image/jpeg' }, JPEG).service.headValidated('k.jpg')).toBe(false);
    expect(await build({ size: 6 * 1024 * 1024, type: 'image/jpeg' }, JPEG).service.headValidated('k.jpg')).toBe(false);
  });
});

describe('StorageService.downloadUrl', () => {
  it('impose le type et le téléchargement dans l’URL signée', async () => {
    const service = new StorageService(config); // client S3 réel : la signature est locale, sans réseau
    const url = new URL(await service.downloadUrl('identity/u/abc.pdf', 60));
    expect(url.searchParams.get('response-content-type')).toBe('application/pdf');
    expect(url.searchParams.get('response-content-disposition')).toBe('attachment; filename="document.pdf"');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('60');
  });
});
