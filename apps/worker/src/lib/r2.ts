import { S3Client, DeleteObjectCommand, type S3ClientConfig } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { createReadStream } from 'node:fs';
import { resolveConfig, invalidateConfigCache, type R2Config } from '@genvid/db';
import { getDb } from './db.js';

let cachedClient: { client: S3Client; cfg: R2Config } | undefined;

async function getR2(): Promise<{ client: S3Client; cfg: R2Config }> {
  if (cachedClient) return cachedClient;
  const { config } = await resolveConfig(getDb(), 'r2');
  if (!config.accountId || !config.accessKeyId || !config.secretAccessKey || !config.bucket) {
    throw new Error('R2 not configured — set R2_* env or enable in /owner/settings');
  }
  const s3Cfg: S3ClientConfig = {
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: false,
  };
  cachedClient = { client: new S3Client(s3Cfg), cfg: config };
  return cachedClient;
}

export function invalidateR2Cache(): void {
  cachedClient = undefined;
  invalidateConfigCache('r2');
}

export interface R2UploadResult {
  key: string;
  url: string;
}

export async function uploadFileToR2(opts: {
  filePath: string;
  key: string;
  contentType: string;
}): Promise<R2UploadResult> {
  const { client, cfg } = await getR2();
  if (!cfg.bucket || !cfg.publicUrl) throw new Error('R2 bucket/publicUrl missing');

  const upload = new Upload({
    client,
    params: {
      Bucket: cfg.bucket,
      Key: opts.key,
      Body: createReadStream(opts.filePath),
      ContentType: opts.contentType,
    },
    partSize: 8 * 1024 * 1024,
    queueSize: 4,
  });
  await upload.done();
  return {
    key: opts.key,
    url: `${cfg.publicUrl.replace(/\/$/, '')}/${opts.key}`,
  };
}

export async function deleteFromR2(key: string): Promise<void> {
  const { client, cfg } = await getR2();
  if (!cfg.bucket) throw new Error('R2 bucket missing');
  await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
}

export async function getR2RetentionDays(): Promise<number> {
  const { config } = await resolveConfig(getDb(), 'r2');
  return config.retentionDays;
}
