import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';

export async function connectDb() {
  let uri = config.mongoUri;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.mongo-dev');
    fs.mkdirSync(dbPath, { recursive: true });
    const mem = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
    uri = mem.getUri();
    console.log('! No MONGODB_URI set - using a local dev MongoDB (data in server/.mongo-dev). Use MongoDB Atlas in production.');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, config.mongoUri ? {} : { dbName: 'time2cart' });
  console.log('MongoDB connected');
}
