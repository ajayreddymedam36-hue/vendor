const Vendor = require('../models/Vendor');
const PerformanceRecord = require('../models/PerformanceRecord');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const Contract = require('../models/Contract');
const RiskAssessment = require('../models/RiskAssessment');
const Notification = require('../models/Notification');

const classifyRisk = (score) => {
  if (score >= 75) return 'Critical';
  if (score >= 55) return 'High';
  if (score >= 30) return 'Medium';
  return 'Low';
};

const evaluateVendorRisk = async (vendorId) => {
  const vendor = await Vendor.findById(vendorId).lean();
  if (!vendor) return null;

  const [perfRecords, quotations, purchaseOrders, contracts] = await Promise.all([
    PerformanceRecord.find({ vendor: vendor._id }).sort({ recordDate: 1 }).lean(),
    Quotation.find({ vendor: vendor._id }).sort({ createdAt: 1 }).lean(),
    PurchaseOrder.find({ vendor: vendor._id }).sort({ createdAt: -1 }).lean(),
    Contract.find({ vendor: vendor._id }).sort({ endDate: 1 }).lean(),
  ]);

  const indicators = [];
  let riskScore = 8; // baseline operational risk

  const historyCount = perfRecords.length;
  const isPreliminary = historyCount < 3;

  // 1. Repeated delivery delays & order rejections
  const delayedRecords = perfRecords.filter((r) => !r.onTimeDelivery || r.deliveryDelayDays > 0);
  const delayedPOs = purchaseOrders.filter((p) => p.status === 'Delayed' || p.status === 'DELAYED' || p.deliveryDelayDays > 0);
  const rejectedPOs = purchaseOrders.filter((p) => p.status === 'REJECTED');
  if (rejectedPOs.length >= 2) {
    riskScore += Math.min(20, rejectedPOs.length * 7);
    indicators.push({
      type: 'Repeated Order Rejections',
      severity: rejectedPOs.length >= 3 ? 'high' : 'medium',
      description: `Vendor rejected ${rejectedPOs.length} purchase order(s), indicating capacity or fulfilment risk.`,
      metricValue: `${rejectedPOs.length} rejected`,
    });
  }
  const delayRate = historyCount > 0 ? delayedRecords.length / historyCount : 0;

  if (delayRate >= 0.4 || delayedPOs.length >= 2) {
    const pts = Math.min(28, Math.round(delayRate * 35) + delayedPOs.length * 4);
    riskScore += pts;
    indicators.push({
      type: 'Delivery Delays',
      severity: delayRate >= 0.5 ? 'high' : 'medium',
      description: `${delayedRecords.length} of ${historyCount} historical deliveries were late (${Math.round(
        delayRate * 100
      )}% delay rate).`,
      metricValue: `${Math.round(delayRate * 100)}% late`,
    });
  } else if (vendor.deliveryRating < 72) {
    riskScore += 14;
    indicators.push({
      type: 'Delivery Delays',
      severity: 'medium',
      description: `Vendor delivery rating is below benchmark (${vendor.deliveryRating}/100).`,
      metricValue: `${vendor.deliveryRating}/100`,
    });
  }

  // 2. Increasing product complaints & declining quality
  if (historyCount >= 2) {
    const mid = Math.floor(historyCount / 2);
    const earlier = perfRecords.slice(0, mid);
    const recent = perfRecords.slice(mid);
    const avg = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0) / (arr.length || 1);

    const earlyComplaints = avg(earlier, (x) => x.complaintsCount || 0);
    const recentComplaints = avg(recent, (x) => x.complaintsCount || 0);
    const earlyQuality = avg(earlier, (x) => x.qualityScore || 80);
    const recentQuality = avg(recent, (x) => x.qualityScore || 80);

    if (recentComplaints > earlyComplaints + 0.5 || recentComplaints >= 2) {
      riskScore += 18;
      indicators.push({
        type: 'Quality Complaints',
        severity: recentComplaints >= 2.5 ? 'high' : 'medium',
        description: `Product complaints increased from ${earlyComplaints.toFixed(1)} to ${recentComplaints.toFixed(
          1
        )} per order cycle.`,
        metricValue: `+${(recentComplaints - earlyComplaints).toFixed(1)} avg`,
      });
    }

    if (earlyQuality - recentQuality >= 8) {
      riskScore += 16;
      indicators.push({
        type: 'Declining Performance',
        severity: earlyQuality - recentQuality >= 15 ? 'high' : 'medium',
        description: `Quality score declined from ${earlyQuality.toFixed(0)} to ${recentQuality.toFixed(
          0
        )} in recent deliveries.`,
        metricValue: `${(recentQuality - earlyQuality).toFixed(0)} pts`,
      });
    }
  } else if (vendor.qualityRating < 72) {
    riskScore += 12;
    indicators.push({
      type: 'Quality Baseline',
      severity: 'medium',
      description: `Quality rating (${vendor.qualityRating}/100) is below NexaTech minimum threshold (75).`,
      metricValue: `${vendor.qualityRating}/100`,
    });
  }

  // 3. Unusual quotation price increases (>10%)
  const quotesByProduct = new Map();
  for (const q of quotations) {
    const key = q.productName.toLowerCase().trim();
    if (!quotesByProduct.has(key)) quotesByProduct.set(key, []);
    quotesByProduct.get(key).push(q);
  }
  for (const [prod, list] of quotesByProduct.entries()) {
    if (list.length >= 2) {
      const prev = list[list.length - 2].unitPrice;
      const curr = list[list.length - 1].unitPrice;
      if (prev > 0) {
        const pct = ((curr - prev) / prev) * 100;
        if (pct >= 10) {
          riskScore += pct >= 20 ? 20 : 14;
          indicators.push({
            type: 'Unusual Price Increase',
            severity: pct >= 20 ? 'high' : 'medium',
            description: `Quotation price for "${list[list.length - 1].productName}" increased by ${pct.toFixed(
              1
            )}% (₹${prev.toLocaleString('en-IN')} → ₹${curr.toLocaleString('en-IN')}).`,
            metricValue: `+${pct.toFixed(1)}%`,
          });
          break;
        }
      }
    }
  }

  // 4. Expired or expiring contracts
  const now = new Date();
  const expiryDate = vendor.contractExpiry ? new Date(vendor.contractExpiry) : null;
  const expiredContract = contracts.find((c) => new Date(c.endDate) < now || c.status === 'Expired');
  const daysToExpiry = expiryDate ? Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24)) : null;

  if (expiredContract || (daysToExpiry !== null && daysToExpiry <= 0)) {
    riskScore += 18;
    indicators.push({
      type: 'Contract Expired',
      severity: 'high',
      description: `Supplier contract has expired (${expiryDate ? expiryDate.toLocaleDateString('en-IN') : 'check contract'}).`,
      metricValue: 'Expired',
    });
  } else if (daysToExpiry !== null && daysToExpiry <= 30) {
    riskScore += 10;
    indicators.push({
      type: 'Contract Expiring Soon',
      severity: 'medium',
      description: `Supplier contract expires in ${daysToExpiry} days.`,
      metricValue: `${daysToExpiry}d left`,
    });
  }

  // 5. Missing vendor documents
  if (!vendor.documentsComplete || (vendor.missingDocuments && vendor.missingDocuments.length > 0)) {
    riskScore += 14;
    indicators.push({
      type: 'Missing Documentation',
      severity: 'medium',
      description: `Missing compliance documents: ${
        vendor.missingDocuments?.length ? vendor.missingDocuments.join(', ') : 'KYC / GST verification'
      }.`,
      metricValue: `${vendor.missingDocuments?.length || 1} missing`,
    });
  }

  if (vendor.status === 'Probation') riskScore += 10;
  if (vendor.status === 'Blacklisted') riskScore = Math.max(riskScore, 90);

  riskScore = Math.max(5, Math.min(100, Math.round(riskScore)));
  const riskCategory = classifyRisk(riskScore);

  const prefix = isPreliminary
    ? `Preliminary Risk Assessment (only ${historyCount} historical performance record${
        historyCount === 1 ? '' : 's'
      } available): `
    : `Historical Risk Analysis (${historyCount} performance records evaluated): `;

  const explanation =
    indicators.length > 0
      ? `${prefix}${indicators.map((i) => i.description).join(' ')}`
      : `${prefix}${vendor.companyName} shows stable delivery, consistent quality, and up-to-date compliance records.`;

  let recommendedAction = 'Continue standard quarterly performance monitoring.';
  if (riskCategory === 'Critical') {
    recommendedAction =
      'Immediately pause new purchase orders, escalate to vendor leadership, and qualify an alternate supplier.';
  } else if (riskCategory === 'High') {
    recommendedAction =
      'Review recent performance anomalies, initiate corrective action plan, and identify a backup supplier before the next order.';
  } else if (riskCategory === 'Medium') {
    recommendedAction =
      'Schedule a supplier review call, resolve pending documentation/contract items, and monitor next 2 deliveries closely.';
  }

  return {
    vendor: vendor._id,
    vendorName: vendor.companyName,
    riskScore,
    riskCategory,
    isPreliminary,
    historyCount,
    indicators,
    explanation,
    recommendedAction,
    evaluatedAt: new Date(),
  };
};

const runFullRiskScan = async () => {
  const vendors = await Vendor.find().lean();
  const assessments = [];
  let newAlerts = 0;

  for (const v of vendors) {
    const result = await evaluateVendorRisk(v._id);
    if (!result) continue;

    const saved = await RiskAssessment.create({
      vendor: v._id,
      riskScore: result.riskScore,
      riskCategory: result.riskCategory,
      isPreliminary: result.isPreliminary,
      historyCount: result.historyCount,
      indicators: result.indicators,
      explanation: result.explanation,
      recommendedAction: result.recommendedAction,
      evaluatedAt: result.evaluatedAt,
      isDemoData: v.isDemoData || false,
    });
    assessments.push({ ...saved.toObject(), vendorDetails: v });

    if (result.riskCategory === 'High' || result.riskCategory === 'Critical') {
      const existingOpenAlert = await Notification.findOne({
        vendor: v._id,
        category: 'High Risk',
        isResolved: false,
      });
      if (!existingOpenAlert) {
        await Notification.create({
          category: 'High Risk',
          vendor: v._id,
          vendorName: v.companyName,
          title: `${result.riskCategory} Risk Detected: ${v.companyName}`,
          description: result.explanation,
          severity: result.riskCategory === 'Critical' ? 'critical' : 'high',
          recommendedAction: result.recommendedAction,
          alertDate: new Date(),
        });
        newAlerts += 1;
      }
    }
  }

  return { assessments, newAlerts };
};

module.exports = {
  evaluateVendorRisk,
  runFullRiskScan,
  classifyRisk,
};
