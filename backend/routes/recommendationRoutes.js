const express = require('express');
const router = express.Router();
const {
  getRecommendations,
  simulateWhatIf,
  decideRecommendation,
} = require('../controllers/recommendationController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getRecommendations);
router.post('/simulate', simulateWhatIf);
router.post('/:quotationId/decision', decideRecommendation);

module.exports = router;
