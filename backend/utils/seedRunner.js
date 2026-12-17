const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { connectDB, disconnectDB } = require('../config/db');
const { seedDemoData } = require('./seedData');

(async () => {
  try {
    await connectDB();
    const res = await seedDemoData({ forceReset: true });
    console.log(res);
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
})();
