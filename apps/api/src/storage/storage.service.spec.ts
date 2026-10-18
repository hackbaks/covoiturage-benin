import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';

const config = {
  get: (k: string) =>
    ({ S3_BUCKET: 'b', S3_REGION: 'us-east-1', S3_ENDPOINT: 'http://localhost:9000', S3_FORCE_PATH_STYLE: true, S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's' })[k],
} as unknown as ConfigService<never, true>;

describe('StorageService : envois présignés', () => {
  const storage = new StorageService(config);

  it('impose le chiffrement côté serveur (AES256) dans les champs et dans les conditions de la politique', async () => {
    const up = await storage.createUpload('identity/u/a.jpg', 'image/jpeg');
    expect(up.fields['x-amz-server-side-encryption']).toBe('AES256');
    const policy = JSON.parse(Buffer.from(up.fields.Policy, 'base64').toString());
    expect(policy.conditions).toEqual(expect.arrayContaining([{ 'x-amz-server-side-encryption': 'AES256' }]));
  });

  it('garde le type et la taille imposés par le stockage', async () => {
    const up = await storage.createUpload('identity/u/a.pdf', 'application/pdf');
    const policy = JSON.parse(Buffer.from(up.fields.Policy, 'base64').toString());
    expect(policy.conditions).toEqual(expect.arrayContaining([['content-length-range', 1, 5 * 1024 * 1024], ['eq', '$Content-Type', 'application/pdf']]));
  });
});
