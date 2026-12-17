const express = require('express');
const router = express.Router();
const {
  getMonitoringStatus,
  updateMonitoringConfig,
  triggerMonitoringSweep,
} = require('../controllers/monitoringController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getMonitoringStatus);
router.put('/config', updateMonitoringConfig);
router.post('/run', triggerMonitoringSweep);

module.exports = router;
