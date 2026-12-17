const express = require('express');
const router = express.Router();
const {
  getApprovals,
  decideApproval,
  requestVendorStatusApproval,
} = require('../controllers/approvalController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getApprovals);
router.post('/vendor-status', requestVendorStatusApproval);
router.post('/:id/decide', authorize('admin', 'procurement_manager'), decideApproval);

module.exports = router;
