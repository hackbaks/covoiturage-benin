import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Env } from '../config/env';
import { SIGNATURE_BYTES, contentDisposition, detectFileType, mimeForKey } from './file-signature';

export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const SERVER_SIDE_ENCRYPTION = 'AES256';
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface PresignedUpload {
  url: string;
  fields: Record<string, string>;
  expiresInSeconds: number;
}

/** Stockage objet privé : aucun fichier n'est accessible par URL publique. */
@Injectable()
export class StorageService {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService<Env, true>) {
    this.bucket = config.get('S3_BUCKET', { infer: true });
    this.s3 = new S3Client({
      region: config.get('S3_REGION', { infer: true }),
      endpoint: config.get('S3_ENDPOINT', { infer: true }),
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
      credentials: {
        accessKeyId: config.get('S3_ACCESS_KEY', { infer: true }),
        secretAccessKey: config.get('S3_SECRET_KEY', { infer: true }),
      },
    });
  }

  /** Autorise un envoi direct du mobile vers le stockage, avec type et taille imposés par le stockage. */
  async createUpload(key: string, contentType: string): Promise<PresignedUpload> {
    const expiresInSeconds = 300;
    const { url, fields } = await createPresignedPost(this.s3, {
      Bucket: this.bucket,
      Key: key,
      Conditions: [
        ['content-length-range', 1, MAX_UPLOAD_BYTES],
        ['eq', '$Content-Type', contentType],
        // Chiffrement au repos exigé par l'envoi lui-même ; la clé gérée (KMS) ou le chiffrement par défaut relèvent du bucket.
        { 'x-amz-server-side-encryption': SERVER_SIDE_ENCRYPTION },
      ],
      Fields: { 'Content-Type': contentType, 'x-amz-server-side-encryption': SERVER_SIDE_ENCRYPTION },
      Expires: expiresInSeconds,
    });
    return { url, fields, expiresInSeconds };
  }

  /** Vérifie qu'un fichier a bien été envoyé ; renvoie sa taille et son type, ou null. */
  async head(key: string): Promise<{ size: number; contentType?: string } | null> {
    try {
      const res = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: res.ContentLength ?? 0, contentType: res.ContentType };
    } catch {
      return null;
    }
  }

  /** Premiers octets d'un objet (requête à plage), ou null si la lecture échoue. */
  async readHeader(key: string): Promise<Uint8Array | null> {
    try {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${SIGNATURE_BYTES - 1}` }));
      return (await res.Body?.transformToByteArray()) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Contrôle après envoi : taille et type déclarés, puis octets réels. Le Content-Type est fourni par le client ;
   * seule la signature du fichier (JPEG, PNG, PDF) prouve ce qu'il contient, et elle doit correspondre au type annoncé.
   */
  async headValidated(key: string, allowed: readonly string[] = ALLOWED_UPLOAD_TYPES): Promise<boolean> {
    const info = await this.head(key);
    if (!info || info.size <= 0 || info.size > MAX_UPLOAD_BYTES || !info.contentType || !allowed.includes(info.contentType)) return false;
    const head = await this.readHeader(key);
    const actual = head ? detectFileType(head) : null;
    return actual !== null && actual === info.contentType && allowed.includes(actual);
  }

  async delete(key: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /**
   * URL de lecture très courte, réservée à la consultation par un administrateur autorisé. Le type et le mode de
   * lecture (téléchargement) sont imposés par la signature, quel que soit le Content-Type enregistré.
   */
  downloadUrl(key: string, ttlSeconds = 120): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentType: mimeForKey(key),
      ResponseContentDisposition: contentDisposition(key),
    });
    return getSignedUrl(this.s3, command, { expiresIn: ttlSeconds });
  }
}
