const RiskAssessment = require('../models/RiskAssessment');
const Vendor = require('../models/Vendor');
const { evaluateVendorRisk, runFullRiskScan } = require('../services/riskEngine');

const getRiskOverview = async (req, res, next) => {
  try {
    const [assessments, vendors] = await Promise.all([
      RiskAssessment.find()
        .populate('vendor', 'companyName vendorName businessCategory status qualityRating reliabilityRating deliveryRating contractExpiry documentsComplete missingDocuments')
        .sort({ evaluatedAt: -1 })
        .lean(),
      Vendor.find().lean(),
    ]);

    const latestByVendor = new Map();
    for (const a of assessments) {
      if (!a.vendor) continue;
      const key = String(a.vendor._id);
      if (!latestByVendor.has(key)) {
        latestByVendor.set(key, a);
      }
    }

    // Ensure every vendor has an assessment (preliminary if newly added)
    for (const v of vendors) {
      if (!latestByVendor.has(String(v._id))) {
        const evalRes = await evaluateVendorRisk(v._id);
        if (evalRes) {
          const saved = await RiskAssessment.create(evalRes);
          latestByVendor.set(String(v._id), { ...saved.toObject(), vendor: v });
        }
      }
    }

    const list = Array.from(latestByVendor.values()).sort((a, b) => b.riskScore - a.riskScore);

    const summary = {
      totalVendors: list.length,
      critical: list.filter((x) => x.riskCategory === 'Critical').length,
      high: list.filter((x) => x.riskCategory === 'High').length,
      medium: list.filter((x) => x.riskCategory === 'Medium').length,
      low: list.filter((x) => x.riskCategory === 'Low').length,
      preliminaryCount: list.filter((x) => x.isPreliminary).length,
    };

    res.json({ success: true, data: list, summary });
  } catch (error) {
    next(error);
  }
};

const triggerRiskScan = async (req, res, next) => {
  try {
    const result = await runFullRiskScan();
    res.json({
      success: true,
      message: `Evaluated ${result.assessments.length} vendor(s). Generated ${result.newAlerts} new alert(s).`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getVendorRiskHistory = async (req, res, next) => {
  try {
    const history = await RiskAssessment.find({ vendor: req.params.vendorId })
      .sort({ evaluatedAt: -1 })
      .lean();
    res.json({ success: true, data: history });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRiskOverview,
  triggerRiskScan,
  getVendorRiskHistory,
};
