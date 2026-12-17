const Vendor = require('../models/Vendor');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const PerformanceRecord = require('../models/PerformanceRecord');
const RiskAssessment = require('../models/RiskAssessment');
const Contract = require('../models/Contract');
const NegotiationHistory = require('../models/NegotiationHistory');

const getVendors = async (req, res, next) => {
  try {
    const {
      search = '',
      category = '',
      status = '',
      sortBy = 'performance',
      page = 1,
      limit = 50,
    } = req.query;

    const filter = {};
    if (category && category !== 'All') filter.businessCategory = category;
    if (status && status !== 'All') filter.status = status;

    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { companyName: regex },
        { vendorName: regex },
        { email: regex },
        { productsSupplied: regex },
        { businessCategory: regex },
      ];
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));

    let sortObj = { qualityRating: -1, reliabilityRating: -1 };
    if (sortBy === 'name') sortObj = { companyName: 1 };
    else if (sortBy === 'quality') sortObj = { qualityRating: -1 };
    else if (sortBy === 'reliability') sortObj = { reliabilityRating: -1 };
    else if (sortBy === 'delivery') sortObj = { deliveryRating: -1 };
    else if (sortBy === 'newest') sortObj = { createdAt: -1 };
    else if (sortBy === 'contractExpiry') sortObj = { contractExpiry: 1 };

    const [vendors, total, latestRisks] = await Promise.all([
      Vendor.find(filter)
        .sort(sortObj)
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Vendor.countDocuments(filter),
      RiskAssessment.find().sort({ evaluatedAt: -1 }).lean(),
    ]);

    const riskByVendor = new Map();
    for (const r of latestRisks) {
      const key = String(r.vendor);
      if (!riskByVendor.has(key)) {
        riskByVendor.set(key, r);
      }
    }

    let enriched = vendors.map((v) => {
      const compositePerformance = Math.round(
        v.qualityRating * 0.35 + v.reliabilityRating * 0.35 + v.deliveryRating * 0.3
      );
      const risk = riskByVendor.get(String(v._id)) || null;
      return {
        ...v,
        compositePerformance,
        latestRisk: risk
          ? {
              riskScore: risk.riskScore,
              riskCategory: risk.riskCategory,
              isPreliminary: risk.isPreliminary,
            }
          : null,
      };
    });

    if (sortBy === 'performance') {
      enriched.sort((a, b) => b.compositePerformance - a.compositePerformance);
    }

    res.json({
      success: true,
      data: enriched,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    next(error);
  }
};

const getVendorById = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.params.id).lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const [quotations, purchaseOrders, performanceRecords, riskAssessments, contracts, negotiations] =
      await Promise.all([
        Quotation.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
        PurchaseOrder.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
        PerformanceRecord.find({ vendor: vendor._id }).sort({ recordDate: -1 }).lean(),
        RiskAssessment.find({ vendor: vendor._id }).sort({ evaluatedAt: -1 }).lean(),
        Contract.find({ vendor: vendor._id }).sort({ endDate: 1 }).lean(),
        NegotiationHistory.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
      ]);

    const activityTimeline = [];
    for (const q of quotations) {
      activityTimeline.push({
        type: 'Quotation',
        date: q.createdAt,
        title: `Quotation ${q.quotationNumber} for ${q.productName}`,
        detail: `₹${Number(q.unitPrice).toLocaleString('en-IN')}/unit · Delivery ${q.deliveryDays} days · Status: ${q.status}`,
      });
    }
    for (const po of purchaseOrders) {
      activityTimeline.push({
        type: 'PurchaseOrder',
        date: po.createdAt,
        title: `PO ${po.poNumber} (${po.status})`,
        detail: `Total Value: ₹${Number(po.totalValue).toLocaleString('en-IN')} · Expected: ${new Date(
          po.expectedDeliveryDate
        ).toLocaleDateString('en-IN')}`,
      });
    }
    for (const pr of performanceRecords) {
      activityTimeline.push({
        type: 'Performance',
        date: pr.recordDate,
        title: pr.onTimeDelivery ? 'On-Time Delivery Recorded' : `Delayed Delivery (${pr.deliveryDelayDays}d late)`,
        detail: `Quality: ${pr.qualityScore}/100 · Reliability: ${pr.reliabilityScore}/100${pr.notes ? ` · ${pr.notes}` : ''}`,
      });
    }
    for (const ra of riskAssessments) {
      activityTimeline.push({
        type: 'Risk',
        date: ra.evaluatedAt,
        title: `Risk Assessment: ${ra.riskCategory} (${ra.riskScore}/100)`,
        detail: ra.explanation,
      });
    }
    activityTimeline.sort((a, b) => new Date(b.date) - new Date(a.date));

    const compositePerformance = Math.round(
      vendor.qualityRating * 0.35 + vendor.reliabilityRating * 0.35 + vendor.deliveryRating * 0.3
    );

    res.json({
      success: true,
      data: {
        vendor: { ...vendor, compositePerformance },
        quotations,
        purchaseOrders,
        performanceRecords,
        riskAssessments,
        contracts,
        negotiations,
        activityTimeline,
      },
    });
  } catch (error) {
    next(error);
  }
};

const createVendor = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (typeof payload.productsSupplied === 'string') {
      payload.productsSupplied = payload.productsSupplied
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (typeof payload.missingDocuments === 'string') {
      payload.missingDocuments = payload.missingDocuments
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    payload.documentsComplete = !(payload.missingDocuments && payload.missingDocuments.length > 0);
    payload.isDemoData = false;

    const vendor = await Vendor.create(payload);

    res.status(201).json({
      success: true,
      data: vendor,
      message: 'Vendor created successfully.',
    });
  } catch (error) {
    next(error);
  }
};

const updateVendor = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (typeof payload.productsSupplied === 'string') {
      payload.productsSupplied = payload.productsSupplied
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (typeof payload.missingDocuments === 'string') {
      payload.missingDocuments = payload.missingDocuments
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (Array.isArray(payload.missingDocuments)) {
      payload.documentsComplete = payload.missingDocuments.length === 0;
    }

    const vendor = await Vendor.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });

    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    res.json({
      success: true,
      data: vendor,
      message: 'Vendor updated successfully.',
    });
  } catch (error) {
    next(error);
  }
};

const deleteVendor = async (req, res, next) => {
  try {
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    await Promise.all([
      Quotation.deleteMany({ vendor: vendor._id }),
      PurchaseOrder.deleteMany({ vendor: vendor._id }),
      PerformanceRecord.deleteMany({ vendor: vendor._id }),
      RiskAssessment.deleteMany({ vendor: vendor._id }),
      Contract.deleteMany({ vendor: vendor._id }),
      NegotiationHistory.deleteMany({ vendor: vendor._id }),
      Vendor.deleteOne({ _id: vendor._id }),
    ]);

    res.json({
      success: true,
      message: `Vendor "${vendor.companyName}" and associated records deleted.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getVendors,
  getVendorById,
  createVendor,
  updateVendor,
  deleteVendor,
};
