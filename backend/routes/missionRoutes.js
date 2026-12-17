const express = require('express');
const router = express.Router();
const {
  startMission,
  getMissions,
  getMissionById,
  retryStep,
} = require('../controllers/missionController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getMissions);
router.post('/', startMission);
router.get('/:id', getMissionById);
router.post('/:id/retry', retryStep);

module.exports = router;
