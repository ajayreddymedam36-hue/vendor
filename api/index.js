const { app } = require('../backend/server');
const { connectDB } = require('../backend/config/db');
const { seedDemoData } = require('../backend/utils/seedData');

let initPromise = null;

const ensureInitialized = async () => {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      await seedDemoData({ forceReset: false });
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
};

module.exports = async (req, res) => {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('[VendorIQ Serverless Error]', err.message);
    return res.status(500).json({
      success: false,
      message: 'Database connection not ready. Ensure MONGO_URI is configured in Vercel Environment Variables.',
    });
  }
};
