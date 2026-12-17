const fs = require('fs');
const Quotation = require('../models/Quotation');
const Vendor = require('../models/Vendor');
const Notification = require('../models/Notification');
const {
  extractQuotationFromFile,
  generateSampleQuotationPdfBuffer,
} = require('../services/quotationExtractor');
const { scoreQuotationCandidates } = require('../services/scoringEngine');

const checkPriceSpikeAndAlert = async (quotation, vendor) => {
  const previousQuotes = await Quotation.find({
    vendor: vendor._id,
    productName: quotation.productName,
    _id: { $ne: quotation._id },
  })
    .sort({ createdAt: -1 })
    .limit(1)
    .lean();

  if (previousQuotes.length > 0 && previousQuotes[0].unitPrice > 0) {
    const prevPrice = previousQuotes[0].unitPrice;
    const pct = ((quotation.unitPrice - prevPrice) / prevPrice) * 100;
    if (pct >= 10) {
      await Notification.create({
        category: 'Price Spike',
        vendor: vendor._id,
        vendorName: vendor.companyName,
        title: `Unusual Price Increase (+${pct.toFixed(1)}%): ${vendor.companyName}`,
        description: `Quotation ${quotation.quotationNumber} for ${quotation.productName} rose from ₹${prevPrice.toLocaleString(
          'en-IN'
        )} to ₹${quotation.unitPrice.toLocaleString('en-IN')}.`,
        severity: pct >= 20 ? 'high' : 'medium',
        recommendedAction: 'Use AI Negotiation Assistant to challenge the price increase or switch to an alternate vendor.',
        alertDate: new Date(),
      });
    }
  }
};

const getQuotations = async (req, res, next) => {
  try {
    const { category = '', status = '', search = '', comparisonGroup = '' } = req.query;
    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (status && status !== 'All') filter.status = status;
    if (comparisonGroup) filter.comparisonGroup = comparisonGroup;
    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ productName: regex }, { quotationNumber: regex }, { specifications: regex }];
    }

    const quotations = await Quotation.find(filter)
      .populate('vendor', 'companyName vendorName businessCategory qualityRating reliabilityRating deliveryRating status documentsComplete')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: quotations });
  } catch (error) {
    next(error);
  }
};

const uploadAndExtractQuotation = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please upload at least one PDF or image quotation file.',
      });
    }

    const { vendorId, comparisonGroup = '', saveDirectly = 'false' } = req.body;
    const results = [];

    for (const file of req.files) {
      const extraction = await extractQuotationFromFile(
        file.path,
        file.mimetype,
        file.originalname
      );

      if (saveDirectly === 'true' && vendorId) {
        const vendor = await Vendor.findById(vendorId);
        if (!vendor) {
          return res.status(404).json({ success: false, message: 'Selected vendor not found.' });
        }

        const uniqueNum = `${extraction.extracted.quotationNumber}-${Math.floor(100 + Math.random() * 900)}`;
        const created = await Quotation.create({
          ...extraction.extracted,
          quotationNumber: uniqueNum,
          vendor: vendor._id,
          comparisonGroup: comparisonGroup || extraction.extracted.productName,
          extractedFromPdf: true,
          extractionMethod: extraction.extractionMethod,
          pdfFilename: file.originalname,
          rawExtractedText: extraction.rawText.slice(0, 4000),
          status: 'Pending Review',
          isDemoData: false,
        });

        await checkPriceSpikeAndAlert(created, vendor);
        const populated = await Quotation.findById(created._id).populate('vendor').lean();
        results.push({ saved: true, quotation: populated, extraction });
      } else {
        results.push({
          saved: false,
          filename: file.originalname,
          ...extraction,
        });
      }

      // Clean up temporary file after extraction to keep disk clean
      if (fs.existsSync(file.path)) {
        fs.unlink(file.path, () => {});
      }
    }

    res.status(201).json({
      success: true,
      data: results,
      message: `Processed ${results.length} quotation file(s).`,
    });
  } catch (error) {
    next(error);
  }
};

const createQuotation = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    const vendor = await Vendor.findById(payload.vendor);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const missingFields = [];
    if (!payload.productName) missingFields.push('productName');
    if (!payload.unitPrice) missingFields.push('unitPrice');
    if (!payload.deliveryDays) missingFields.push('deliveryDays');
    if (!payload.paymentTerms) missingFields.push('paymentTerms');

    const created = await Quotation.create({
      ...payload,
      quotationNumber: payload.quotationNumber || `QT-${Date.now().toString().slice(-6)}`,
      comparisonGroup: payload.comparisonGroup || payload.productName,
      missingFields,
      isDemoData: false,
    });

    await checkPriceSpikeAndAlert(created, vendor);
    const populated = await Quotation.findById(created._id).populate('vendor').lean();

    res.status(201).json({
      success: true,
      data: populated,
      message: 'Quotation saved successfully.',
    });
  } catch (error) {
    next(error);
  }
};

const compareQuotations = async (req, res, next) => {
  try {
    const { quotationIds, productName, comparisonGroup } = req.body;
    let query = {};

    if (Array.isArray(quotationIds) && quotationIds.length > 0) {
      query._id = { $in: quotationIds };
    } else if (comparisonGroup) {
      query.comparisonGroup = comparisonGroup;
    } else if (productName) {
      query.productName = new RegExp(productName, 'i');
    }

    const quotations = await Quotation.find(query).populate('vendor').lean();
    if (quotations.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No quotations matched the comparison criteria.',
      });
    }

    const analysis = scoreQuotationCandidates(quotations);

    res.json({
      success: true,
      data: {
        quotations,
        ...analysis,
      },
    });
  } catch (error) {
    next(error);
  }
};

const deleteQuotation = async (req, res, next) => {
  try {
    const deleted = await Quotation.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Quotation not found.' });
    }
    res.json({ success: true, message: 'Quotation deleted.' });
  } catch (error) {
    next(error);
  }
};

const downloadSamplePdf = async (req, res, next) => {
  try {
    const preset = req.params.preset || 'laptop-a';
    const pdfBuffer = await generateSampleQuotationPdfBuffer(preset);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="sample-quotation-${preset}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

const sendQuotationRequest = async (req, res, next) => {
  try {
    const { vendorIds = [], productName, category = 'Electronics', specifications = '', quantity = 10, deliveryDays = 7, validUntil } = req.body;
    if (!Array.isArray(vendorIds) || vendorIds.length === 0 || !productName) {
      return res.status(400).json({ success: false, message: 'Vendor(s) and product name are required.' });
    }

    const created = [];
    for (const vid of vendorIds) {
      const v = await Vendor.findById(vid).lean();
      if (!v) continue;

      const rfq = await Quotation.create({
        quotationNumber: `RFQ-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
        vendor: v._id,
        requestedBy: req.user._id,
        isQuotationRequest: true,
        productName: productName.trim(),
        category,
        specifications,
        quantity: Number(quantity) || 10,
        unitPrice: 0,
        taxPercent: 18,
        deliveryDays: Number(deliveryDays) || 7,
        validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        status: 'Pending',
        comparisonGroup: productName.trim(),
      });
      created.push(rfq);

      await Notification.create({
        category: 'Quotation Request',
        recipientRole: 'vendor',
        vendor: v._id,
        vendorName: v.companyName,
        title: `New Quotation Request (RFQ): ${productName.trim()}`,
        description: `NexaTech Manufacturing requested a quotation for ${quantity} × ${productName.trim()}.`,
        severity: 'medium',
        recommendedAction: 'Submit your unit price, taxes, and delivery timeline in Quotations.',
        alertDate: new Date(),
      });
    }

    res.status(201).json({
      success: true,
      data: created,
      message: `Sent RFQ to ${created.length} vendor(s).`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getQuotations,
  uploadAndExtractQuotation,
  createQuotation,
  compareQuotations,
  deleteQuotation,
  downloadSamplePdf,
  sendQuotationRequest,
};
