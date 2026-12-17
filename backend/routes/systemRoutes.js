const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { seedDemoData } = require('../utils/seedData');
const { getDbStatus } = require('../config/db');
const { isLlmConfigured } = require('../services/llmService');

router.get('/health', (req, res) => {
  res.json({
    success: true,
    service: 'VendorIQ API',
    timestamp: new Date().toISOString(),
    database: getDbStatus(),
    llmProvider: isLlmConfigured() || 'deterministic-demo',
  });
});

router.post('/reset-demo', protect, authorize('admin', 'procurement_manager'), async (req, res, next) => {
  try {
    const result = await seedDemoData({ forceReset: true });
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
