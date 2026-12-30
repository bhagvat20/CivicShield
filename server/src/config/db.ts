import mongoose from 'mongoose';
import { env } from './env';

let memoryServerInstance: { stop: () => Promise<boolean>; getUri: () => string } | null = null;
let usingInMemory = false;

export function isUsingInMemoryDb(): boolean {
  return usingInMemory;
}

export async function connectDB(overrideUri?: string): Promise<string> {
  mongoose.set('strictQuery', true);

  if (overrideUri) {
    await mongoose.connect(overrideUri);
    usingInMemory = false;
    return overrideUri;
  }

  if (env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create({
      instance: { dbName: 'civicshield' },
    });
    memoryServerInstance = mongod;
    const uri = mongod.getUri();
    await mongoose.connect(uri);
    usingInMemory = true;
    console.log(`[DB] Connected to embedded MongoDB (mongodb-memory-server) at ${uri}`);
    return uri;
  }

  try {
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 4000 });
    usingInMemory = false;
    console.log(`[DB] Connected to MongoDB at ${env.mongodbUri}`);
    return env.mongodbUri;
  } catch (err) {
    if (env.isProd) {
      throw err;
    }
    console.warn(`[DB] Local MongoDB unreachable (${(err as Error).message}). Starting embedded MongoDB for dev mode...`);
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create({
      instance: { dbName: 'civicshield' },
    });
    memoryServerInstance = mongod;
    const uri = mongod.getUri();
    await mongoose.connect(uri);
    usingInMemory = true;
    console.log(`[DB] Connected to embedded MongoDB at ${uri}`);
    return uri;
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServerInstance) {
    await memoryServerInstance.stop();
    memoryServerInstance = null;
  }
}
