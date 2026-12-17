const express = require('express');
const router = express.Router();
const {
  getDashboardOverview,
  getAnalyticsData,
  exportAnalyticsCsv,
} = require('../controllers/dashboardController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/overview', getDashboardOverview);
router.get('/analytics', getAnalyticsData);
router.get('/analytics/export', exportAnalyticsCsv);

module.exports = router;
