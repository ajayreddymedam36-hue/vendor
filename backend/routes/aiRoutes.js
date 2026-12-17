const express = require('express');
const router = express.Router();
const {
  queryAssistant,
  generateNegotiation,
  saveNegotiation,
  getNegotiationHistory,
  getAiStatus,
} = require('../controllers/aiController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/status', getAiStatus);
router.post('/assistant', queryAssistant);
router.post('/negotiate/draft', generateNegotiation);
router.post('/negotiate/save', saveNegotiation);
router.get('/negotiate/history', getNegotiationHistory);

module.exports = router;
