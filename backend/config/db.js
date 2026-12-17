const mongoose = require('mongoose');

let memoryServer = null;
let dbConnectionInfo = {
  mode: 'disconnected',
  uri: null,
  host: null,
};

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/vendoriq';
  const allowFallback = !process.env.VERCEL && process.env.USE_MEMORY_DB_FALLBACK !== 'false';

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3500,
    });
    dbConnectionInfo = {
      mode: 'mongodb',
      uri: mongoUri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@'),
      host: conn.connection.host,
    };
    console.log(`[VendorIQ DB] Connected to MongoDB: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    console.warn(`[VendorIQ DB] Primary MongoDB connection failed (${err.message}).`);
    if (!allowFallback) {
      throw err;
    }

    try {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      console.log('[VendorIQ DB] Starting embedded MongoDB instance for local/demo persistence...');
      memoryServer = await MongoMemoryServer.create();
      const memUri = memoryServer.getUri();
      const conn = await mongoose.connect(memUri);
      dbConnectionInfo = {
        mode: 'embedded-mongodb',
        uri: memUri,
        host: conn.connection.host,
      };
      console.log(`[VendorIQ DB] Embedded MongoDB active at ${conn.connection.host}`);
      return conn;
    } catch (memErr) {
      console.error('[VendorIQ DB] Embedded MongoDB fallback failed:', memErr.message);
      throw memErr;
    }
  }
};

const disconnectDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};

const getDbStatus = () => ({
  ...dbConnectionInfo,
  readyState: mongoose.connection.readyState,
});

module.exports = { connectDB, disconnectDB, getDbStatus };
