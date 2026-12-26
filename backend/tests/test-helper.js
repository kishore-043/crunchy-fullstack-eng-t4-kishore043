process.env.NODE_ENV = "test";
process.env.APP_ENV = "test";
process.env.LOG_LEVEL = "silent";

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Item } from "../src/modules/items/item.model.js";

let mongoServer = null;

function resolveBinaryOptions() {
  const cachedPath = path.join(
    os.homedir(),
    ".cache",
    "mongodb-binaries",
    "mongod-x64-win32-5.0.19.exe"
  );
  if (fs.existsSync(cachedPath)) {
    return { systemBinary: cachedPath };
  }
  return undefined;
}

export async function initTestDB() {
  if (mongoose.connection.readyState !== 0) {
    return;
  }

  // In CI, MONGODB_URI points to the mongo:7 service container
  if (process.env.MONGODB_URI && process.env.MONGODB_URI.includes("crunchy_t4_ci")) {
    await mongoose.connect(process.env.MONGODB_URI);
  } else {
    const binary = resolveBinaryOptions();
    mongoServer = await MongoMemoryServer.create(binary ? { binary } : undefined);
    await mongoose.connect(mongoServer.getUri());
  }

  await cleanCollections();
}

export async function cleanCollections() {
  if (mongoose.connection.readyState === 1) {
    await Item.deleteMany({});
  }
}

export async function closeTestDB() {
  await cleanCollections();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}
