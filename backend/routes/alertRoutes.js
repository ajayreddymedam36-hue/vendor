const express = require('express');
const router = express.Router();
const {
  getNotifications,
  markAsRead,
  markAsResolved,
  markAllRead,
} = require('../controllers/alertController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getNotifications);
router.patch('/mark-all-read', markAllRead);
router.patch('/:id/read', markAsRead);
router.patch('/:id/resolve', markAsResolved);

module.exports = router;
