const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const {
  getQuotations,
  uploadAndExtractQuotation,
  createQuotation,
  compareQuotations,
  deleteQuotation,
  downloadSamplePdf,
  sendQuotationRequest,
} = require('../controllers/quotationController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/sample-pdf/:preset', downloadSamplePdf);
router.use(protect, authorize('admin', 'procurement_manager'));
router.get('/', getQuotations);
router.post('/upload', upload.array('files', 5), uploadAndExtractQuotation);
router.post('/request', sendQuotationRequest);
router.post('/', createQuotation);
router.post('/compare', compareQuotations);
router.delete('/:id', deleteQuotation);

module.exports = router;
