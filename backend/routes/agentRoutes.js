const express = require('express');
const router = express.Router();
const {
  getCommandCenterStatus,
  getAgentLogs,
  getMemories,
  createMemory,
  deleteMemory,
} = require('../controllers/missionController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/command-center', getCommandCenterStatus);
router.get('/logs', getAgentLogs);
router.get('/memory', getMemories);
router.post('/memory', createMemory);
router.delete('/memory/:id', deleteMemory);

module.exports = router;
