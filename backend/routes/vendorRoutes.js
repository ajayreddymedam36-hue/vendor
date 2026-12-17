const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const {
  getVendors,
  getVendorById,
  createVendor,
  updateVendor,
  deleteVendor,
} = require('../controllers/vendorController');
const {
  registerVendor,
  getRegistrationStatus,
  resubmitRegistration,
} = require('../controllers/vendorRegistrationController');
const { protect, authorize } = require('../middleware/authMiddleware');

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const docUploadFields = upload.fields([
  { name: 'gstCertificate', maxCount: 1 },
  { name: 'businessRegistration', maxCount: 1 },
  { name: 'panDocument', maxCount: 1 },
  { name: 'otherDocument', maxCount: 1 },
]);

// Public Vendor Registration
router.post('/register', registrationLimiter, docUploadFields, registerVendor);

router.use(protect);

// Vendor self-service registration status & resubmission (available while PENDING_APPROVAL / REJECTED)
router.get('/registration-status', authorize('vendor'), getRegistrationStatus);
router.put('/registration-resubmit', authorize('vendor'), docUploadFields, resubmitRegistration);

// Admin & Procurement Manager vendor directory routes
router.get('/', authorize('admin', 'procurement_manager'), getVendors);
router.get('/:id', authorize('admin', 'procurement_manager'), getVendorById);
router.post('/', authorize('admin', 'procurement_manager'), createVendor);
router.put('/:id', authorize('admin', 'procurement_manager'), updateVendor);
router.delete('/:id', authorize('admin', 'procurement_manager'), deleteVendor);

module.exports = router;
