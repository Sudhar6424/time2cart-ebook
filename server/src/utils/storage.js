import fs from 'fs';
import path from 'path';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { config } from '../config.js';

// Private object storage. Files are never served statically; they are only streamed
// through authenticated API routes using short-lived tokens.
const localPath = (key) => {
  const p = path.resolve(config.storageDir, key);
  if (!p.startsWith(config.storageDir + path.sep)) throw new Error('Invalid storage key');
  return p;
};

const local = {
  name: 'local-private',
  async put(key, filePath) {
    const dest = localPath(key);
    await fs.promises.mkdir(path.dirname(dest), { recursive: true });
    await fs.promises.copyFile(filePath, dest);
  },
  async get(key) {
    const p = localPath(key);
    const st = await fs.promises.stat(p);
    return { stream: fs.createReadStream(p), size: st.size };
  },
  async remove(key) { await fs.promises.rm(localPath(key), { force: true }); },
};

let s3client;
const s3 = {
  name: 's3-private',
  client() {
    return (s3client ||= new S3Client({ region: config.s3.region }));
  },
  async put(key, filePath, contentType) {
    const st = await fs.promises.stat(filePath);
    await this.client().send(new PutObjectCommand({
      Bucket: config.s3.bucket, Key: key, Body: fs.createReadStream(filePath),
      ContentLength: st.size, ContentType: contentType, ServerSideEncryption: 'AES256',
    }));
  },
  async get(key) {
    const r = await this.client().send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }));
    return { stream: r.Body, size: r.ContentLength };
  },
  async remove(key) {
    await this.client().send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
  },
};

export const storage = config.s3.bucket ? s3 : local;
