const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const {
  getAdminVendors,
  getPendingVendorRegistrations,
  getAdminVendorDetails,
  approveVendorRegistration,
  rejectVendorRegistration,
  suspendVendorAccount,
  reactivateVendorAccount,
  updateInvoicePaymentStatus,
  sendAdminMessageToVendor,
  replySupportTicketAsAdmin,
} = require('../controllers/adminVendorController');

router.use(protect, authorize('admin'));

router.get('/vendors', getAdminVendors);
router.get('/vendors/pending', getPendingVendorRegistrations);
router.get('/vendors/:id', getAdminVendorDetails);
router.patch('/vendors/:id/approve', approveVendorRegistration);
router.patch('/vendors/:id/reject', rejectVendorRegistration);
router.patch('/vendors/:id/suspend', suspendVendorAccount);
router.patch('/vendors/:id/reactivate', reactivateVendorAccount);
router.post('/vendors/:id/message', sendAdminMessageToVendor);

router.patch('/invoices/:invoiceId/status', updateInvoicePaymentStatus);
router.post('/support/:ticketId/reply', replySupportTicketAsAdmin);

module.exports = router;
