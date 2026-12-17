const express = require('express');
const router = express.Router();
const {
  getRiskOverview,
  triggerRiskScan,
  getVendorRiskHistory,
} = require('../controllers/riskController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getRiskOverview);
router.post('/scan', triggerRiskScan);
router.get('/vendor/:vendorId', getVendorRiskHistory);

module.exports = router;
