const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { protect, requireApprovedVendor } = require('../middleware/authMiddleware');
const {
  getVendorDashboard,
  getVendorOrders,
  getVendorOrderById,
  acceptVendorOrder,
  rejectVendorOrder,
  updateVendorOrderStatus,
  submitOrderChangeRequest,
  addOrderShipment,
  getVendorShipments,
  getVendorQuotations,
  submitVendorQuotation,
  updateVendorQuotation,
  uploadQuotationDocument,
  getVendorProducts,
  createVendorProduct,
  updateVendorProduct,
  deleteVendorProduct,
  getVendorInvoices,
  uploadVendorInvoice,
  getVendorNotifications,
  markVendorNotificationRead,
  markAllVendorNotificationsRead,
  getVendorProfile,
  updateVendorProfile,
  updateVendorDocuments,
  getVendorPerformanceAnalytics,
  getVendorSupportTickets,
  createVendorSupportTicket,
  replyVendorSupportTicket,
} = require('../controllers/vendorPortalController');

// Every route under /api/vendor/* requires an authenticated AND Admin-approved Vendor account.
// Vendor identity is strictly derived from req.user.vendorId on the server.
router.use(protect, requireApprovedVendor);

// Dashboard & Profile
router.get('/dashboard', getVendorDashboard);
router.get('/profile', getVendorProfile);
router.patch('/profile', updateVendorProfile);
router.post(
  '/documents',
  upload.fields([
    { name: 'gstCertificate', maxCount: 1 },
    { name: 'businessRegistration', maxCount: 1 },
    { name: 'panDocument', maxCount: 1 },
    { name: 'otherDocument', maxCount: 1 },
  ]),
  updateVendorDocuments
);

// Orders & Shipments
router.get('/orders', getVendorOrders);
router.get('/orders/:id', getVendorOrderById);
router.patch('/orders/:id/accept', acceptVendorOrder);
router.patch('/orders/:id/reject', rejectVendorOrder);
router.patch('/orders/:id/status', upload.single('document'), updateVendorOrderStatus);
router.post('/orders/:id/change-request', submitOrderChangeRequest);
router.post('/orders/:id/shipment', upload.single('document'), addOrderShipment);
router.get('/shipments', getVendorShipments);

// Quotations
router.get('/quotations', getVendorQuotations);
router.post('/quotations', upload.single('document'), submitVendorQuotation);
router.patch('/quotations/:id', upload.single('document'), updateVendorQuotation);
router.post('/quotations/:id/upload', upload.single('document'), uploadQuotationDocument);

// Products & Inventory
router.get('/products', getVendorProducts);
router.post('/products', upload.single('image'), createVendorProduct);
router.patch('/products/:id', upload.single('image'), updateVendorProduct);
router.delete('/products/:id', deleteVendorProduct);

// Invoices & Payments
router.get('/invoices', getVendorInvoices);
router.post('/invoices', upload.single('document'), uploadVendorInvoice);

// Notifications
router.get('/notifications', getVendorNotifications);
router.patch('/notifications/read-all', markAllVendorNotificationsRead);
router.patch('/notifications/:id/read', markVendorNotificationRead);

// Performance Analytics
router.get('/performance', getVendorPerformanceAnalytics);

// Support
router.get('/support', getVendorSupportTickets);
router.post('/support', createVendorSupportTicket);
router.post('/support/:id/reply', replyVendorSupportTicket);

module.exports = router;
