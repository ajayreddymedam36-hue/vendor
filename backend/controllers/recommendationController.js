const Quotation = require('../models/Quotation');
const { scoreQuotationCandidates, DEFAULT_WEIGHTS } = require('../services/scoringEngine');

const getRecommendations = async (req, res, next) => {
  try {
    const quotations = await Quotation.find({ status: { $ne: 'Pending' }, unitPrice: { $gt: 0 } })
      .populate('vendor')
      .sort({ createdAt: -1 })
      .lean();

    // Group quotations by comparisonGroup || productName
    const groups = new Map();
    for (const q of quotations) {
      const key = (q.comparisonGroup || q.productName || 'General').trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(q);
    }

    const recommendations = [];
    for (const [groupName, items] of groups.entries()) {
      const analysis = scoreQuotationCandidates(items, DEFAULT_WEIGHTS);
      recommendations.push({
        groupName,
        category: items[0]?.category || 'Electronics',
        quotationCount: items.length,
        ...analysis,
      });
    }

    // Prioritize multi-vendor comparison groups first
    recommendations.sort((a, b) => b.quotationCount - a.quotationCount);

    res.json({
      success: true,
      data: recommendations,
      formula: {
        priceWeight: 0.30,
        deliveryWeight: 0.25,
        qualityWeight: 0.25,
        reliabilityWeight: 0.20,
      },
    });
  } catch (error) {
    next(error);
  }
};

const simulateWhatIf = async (req, res, next) => {
  try {
    const { quotationIds = [], groupName = '', overrides = {}, weights = DEFAULT_WEIGHTS } = req.body;

    let filter = {};
    if (Array.isArray(quotationIds) && quotationIds.length > 0) {
      filter._id = { $in: quotationIds };
    } else if (groupName) {
      filter.$or = [{ comparisonGroup: groupName }, { productName: groupName }];
    }

    const quotations = await Quotation.find(filter).populate('vendor').lean();
    if (quotations.length === 0) {
      return res.status(404).json({ success: false, message: 'No quotations found for simulation.' });
    }

    const simulatedQuotations = quotations.map((q) => {
      const ov = overrides[String(q._id)];
      if (!ov) return q;

      const unitPrice = ov.unitPrice != null ? Number(ov.unitPrice) : q.unitPrice;
      const deliveryDays = ov.deliveryDays != null ? Number(ov.deliveryDays) : q.deliveryDays;
      const quantity = ov.quantity != null ? Number(ov.quantity) : q.quantity;
      const totalAmount = Math.round(quantity * unitPrice * (1 + (q.taxPercent ?? 18) / 100));

      return {
        ...q,
        unitPrice,
        deliveryDays,
        quantity,
        totalAmount,
        vendor: {
          ...q.vendor,
          qualityRating: ov.qualityRating != null ? Number(ov.qualityRating) : q.vendor?.qualityRating,
          reliabilityRating:
            ov.reliabilityRating != null ? Number(ov.reliabilityRating) : q.vendor?.reliabilityRating,
          deliveryRating:
            ov.deliveryRating != null ? Number(ov.deliveryRating) : q.vendor?.deliveryRating,
        },
      };
    });

    const baseline = scoreQuotationCandidates(quotations, DEFAULT_WEIGHTS);
    const simulated = scoreQuotationCandidates(simulatedQuotations, weights);

    res.json({
      success: true,
      data: {
        baselineBestVendor: baseline.bestOption?.vendorName,
        baselineBestScore: baseline.bestOption?.scores?.finalScore,
        winnerChanged:
          String(baseline.bestOption?.quotationId) !== String(simulated.bestOption?.quotationId),
        simulated,
      },
    });
  } catch (error) {
    next(error);
  }
};

const decideRecommendation = async (req, res, next) => {
  try {
    const { quotationId } = req.params;
    const { decision, overrideReason = '', computedScore = null } = req.body;

    if (!['Approved', 'Rejected', 'Overridden'].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: 'Decision must be Approved, Rejected, or Overridden.',
      });
    }

    if (decision === 'Overridden' && !overrideReason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A recorded reason is required when overriding an AI recommendation.',
      });
    }

    const quotation = await Quotation.findById(quotationId).populate('vendor');
    if (!quotation) {
      return res.status(404).json({ success: false, message: 'Quotation not found.' });
    }

    quotation.recommendationDecision = {
      status: decision,
      overrideReason: overrideReason.trim(),
      computedScore,
      decidedBy: req.user._id,
      decidedAt: new Date(),
    };

    if (decision === 'Approved' || decision === 'Overridden') {
      quotation.status = 'Approved';
    } else if (decision === 'Rejected') {
      quotation.status = 'Rejected';
    }

    await quotation.save();

    res.json({
      success: true,
      data: quotation,
      message: `Recommendation marked as ${decision}.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRecommendations,
  simulateWhatIf,
  decideRecommendation,
};
