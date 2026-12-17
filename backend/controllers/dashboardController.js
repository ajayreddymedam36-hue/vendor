const Vendor = require('../models/Vendor');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const PerformanceRecord = require('../models/PerformanceRecord');
const RiskAssessment = require('../models/RiskAssessment');
const Notification = require('../models/Notification');
const Contract = require('../models/Contract');
const { scoreQuotationCandidates } = require('../services/scoringEngine');
const { getDbStatus } = require('../config/db');
const { isLlmConfigured } = require('../services/llmService');

const getDashboardOverview = async (req, res, next) => {
  try {
    const [vendors, quotations, purchaseOrders, performanceRecords, riskAssessments, notifications, contracts] =
      await Promise.all([
        Vendor.find().lean(),
        Quotation.find().populate('vendor').sort({ createdAt: -1 }).lean(),
        PurchaseOrder.find().populate('vendor').sort({ createdAt: -1 }).lean(),
        PerformanceRecord.find().populate('vendor').sort({ recordDate: 1 }).lean(),
        RiskAssessment.find().populate('vendor').sort({ evaluatedAt: -1 }).lean(),
        Notification.find().sort({ alertDate: -1 }).lean(),
        Contract.find().populate('vendor').sort({ endDate: 1 }).lean(),
      ]);

    const totalVendors = vendors.length;
    const activeVendors = vendors.filter((v) => v.status === 'Active').length;
    const pendingQuotations = quotations.filter((q) => q.status === 'Pending Review').length;

    const totalPurchaseValue = purchaseOrders
      .filter((po) => po.status !== 'Cancelled')
      .reduce((sum, po) => sum + (po.totalValue || 0), 0);

    // Compute potential cost savings across quotation groups using deterministic scoringEngine
    const groups = new Map();
    for (const q of quotations) {
      if (q.status === 'Pending' || Number(q.unitPrice) <= 0) continue;
      const key = (q.comparisonGroup || q.productName).trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(q);
    }

    let potentialCostSavings = 0;
    const recommendedVendorsMap = new Map();
    for (const [groupName, items] of groups.entries()) {
      const scored = scoreQuotationCandidates(items);
      if (items.length > 1) {
        potentialCostSavings += scored.savingsVsHighest;
      }
      if (scored.bestOption) {
        recommendedVendorsMap.set(groupName, {
          groupName,
          vendorName: scored.bestOption.vendorName,
          vendorId: scored.bestOption.vendorId,
          productName: scored.bestOption.productName,
          finalScore: scored.bestOption.scores.finalScore,
          savingsVsHighest: scored.savingsVsHighest,
          unitPrice: scored.bestOption.unitPrice,
        });
      }
    }

    // Latest risk per vendor
    const latestRiskMap = new Map();
    for (const r of riskAssessments) {
      const vid = String(r.vendor?._id || r.vendor);
      if (!latestRiskMap.has(vid)) latestRiskMap.set(vid, r);
    }
    const latestRisks = Array.from(latestRiskMap.values());
    const highRiskVendors = latestRisks.filter(
      (r) => r.riskCategory === 'High' || r.riskCategory === 'Critical'
    ).length;

    // Chart 1: Vendor performance comparison (top 8 vendors)
    const vendorPerformanceComparison = vendors
      .map((v) => ({
        name: v.companyName.split(' ').slice(0, 2).join(' '),
        fullName: v.companyName,
        quality: v.qualityRating,
        delivery: v.deliveryRating,
        reliability: v.reliabilityRating,
        composite: Math.round(v.qualityRating * 0.35 + v.reliabilityRating * 0.35 + v.deliveryRating * 0.3),
      }))
      .sort((a, b) => b.composite - a.composite)
      .slice(0, 8);

    // Chart 2 & 5: Monthly procurement expenditure & savings over time
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyMap = new Map();
    for (const po of purchaseOrders) {
      if (po.status === 'Cancelled') continue;
      const d = new Date(po.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
      if (!monthlyMap.has(key)) {
        monthlyMap.set(key, { key, month: label, expenditure: 0, savings: 0, orders: 0 });
      }
      const entry = monthlyMap.get(key);
      entry.expenditure += po.totalValue || 0;
      entry.savings += Math.round((po.totalValue || 0) * 0.085);
      entry.orders += 1;
    }
    const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));

    // Chart 3: Vendor delivery performance
    const vendorDeliveryPerformance = vendors.slice(0, 8).map((v) => {
      const total = v.deliveryStats?.totalDeliveries || 0;
      const onTime = v.deliveryStats?.onTimeDeliveries || 0;
      const onTimePct = total > 0 ? Math.round((onTime / total) * 100) : v.deliveryRating;
      return {
        name: v.companyName.split(' ').slice(0, 2).join(' '),
        onTimePct,
        avgDelayDays: v.deliveryStats?.avgDelayDays || 0,
      };
    });

    // Chart 4: Quality score distribution
    const qualityDistribution = [
      { bucket: '90-100 (Elite)', count: vendors.filter((v) => v.qualityRating >= 90).length },
      { bucket: '80-89 (Strong)', count: vendors.filter((v) => v.qualityRating >= 80 && v.qualityRating < 90).length },
      { bucket: '70-79 (Average)', count: vendors.filter((v) => v.qualityRating >= 70 && v.qualityRating < 80).length },
      { bucket: '<70 (Needs Review)', count: vendors.filter((v) => v.qualityRating < 70).length },
    ];

    // Additional sections
    const pendingApprovals = [
      ...purchaseOrders
        .filter((po) => po.status === 'Pending Approval')
        .map((po) => ({
          id: po._id,
          type: 'Purchase Order',
          title: `${po.poNumber} · ${po.vendor?.companyName || 'Vendor'}`,
          amount: po.totalValue,
          date: po.createdAt,
        })),
      ...quotations
        .filter((q) => q.status === 'Pending Review')
        .slice(0, 4)
        .map((q) => ({
          id: q._id,
          type: 'Quotation Review',
          title: `${q.quotationNumber} · ${q.productName}`,
          amount: q.totalAmount,
          date: q.createdAt,
        })),
    ].slice(0, 6);

    const highRiskNotifications = notifications
      .filter((n) => !n.isResolved && (n.severity === 'high' || n.severity === 'critical'))
      .slice(0, 5);

    const upcomingContractRenewals = contracts
      .filter((c) => {
        const days = Math.ceil((new Date(c.endDate) - new Date()) / (1000 * 60 * 60 * 24));
        return days <= 60;
      })
      .slice(0, 5)
      .map((c) => ({
        id: c._id,
        contractNumber: c.contractNumber,
        vendorName: c.vendor?.companyName || 'Vendor',
        title: c.title,
        endDate: c.endDate,
        annualValue: c.annualValue,
        status: c.status,
      }));

    const recentActivities = [
      ...purchaseOrders.slice(0, 4).map((po) => ({
        id: `po-${po._id}`,
        type: 'PO',
        title: `PO ${po.poNumber} (${po.status})`,
        subtitle: `${po.vendor?.companyName || 'Vendor'} · ₹${Number(po.totalValue).toLocaleString('en-IN')}`,
        date: po.updatedAt || po.createdAt,
      })),
      ...quotations.slice(0, 4).map((q) => ({
        id: `qt-${q._id}`,
        type: 'Quotation',
        title: `Quotation ${q.quotationNumber} (${q.status})`,
        subtitle: `${q.vendor?.companyName || 'Vendor'} · ${q.productName}`,
        date: q.createdAt,
      })),
    ]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 6);

    const hasDemoData = vendors.some((v) => v.isDemoData);

    res.json({
      success: true,
      data: {
        isDemoMode: hasDemoData,
        companyName: 'NexaTech Manufacturing',
        kpis: {
          totalVendors,
          activeVendors,
          pendingQuotations,
          totalPurchaseValue,
          potentialCostSavings,
          highRiskVendors,
        },
        charts: {
          vendorPerformanceComparison,
          monthlyProcurementExpenditure: monthlySeries,
          vendorDeliveryPerformance,
          qualityScoreDistribution: qualityDistribution,
          procurementSavingsOverTime: monthlySeries,
        },
        sections: {
          recentActivities,
          pendingApprovals,
          highRiskNotifications,
          recommendedVendors: Array.from(recommendedVendorsMap.values()).slice(0, 5),
          upcomingContractRenewals,
        },
        systemStatus: {
          database: getDbStatus(),
          llmConfigured: Boolean(isLlmConfigured()),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

const buildAnalyticsDataset = async ({ startDate, endDate, category, vendorId }) => {
  const poFilter = { status: { $ne: 'Cancelled' } };
  if (vendorId && vendorId !== 'All') poFilter.vendor = vendorId;
  if (startDate || endDate) {
    poFilter.createdAt = {};
    if (startDate) poFilter.createdAt.$gte = new Date(startDate);
    if (endDate) poFilter.createdAt.$lte = new Date(endDate);
  }

  const [vendors, purchaseOrders, quotations, perfRecords, riskAssessments] = await Promise.all([
    Vendor.find().lean(),
    PurchaseOrder.find(poFilter).populate('vendor').sort({ createdAt: 1 }).lean(),
    Quotation.find().populate('vendor').lean(),
    PerformanceRecord.find().populate('vendor').sort({ recordDate: 1 }).lean(),
    RiskAssessment.find().populate('vendor').sort({ evaluatedAt: -1 }).lean(),
  ]);

  const filteredPOs =
    category && category !== 'All'
      ? purchaseOrders.filter((po) => po.vendor?.businessCategory === category)
      : purchaseOrders;

  const filteredVendors = vendors.filter((v) => {
    if (category && category !== 'All' && v.businessCategory !== category) return false;
    if (vendorId && vendorId !== 'All' && String(v._id) !== vendorId) return false;
    return true;
  });

  const filteredPerf = perfRecords.filter((p) => {
    if (category && category !== 'All' && p.vendor?.businessCategory !== category) return false;
    if (vendorId && vendorId !== 'All' && String(p.vendor?._id || p.vendor) !== vendorId) return false;
    if (startDate && new Date(p.recordDate) < new Date(startDate)) return false;
    if (endDate && new Date(p.recordDate) > new Date(endDate)) return false;
    return true;
  });

  const totalSpending = filteredPOs.reduce((s, po) => s + (po.totalValue || 0), 0);
  const avgVendorPerformance = filteredVendors.length
    ? Math.round(
        filteredVendors.reduce(
          (s, v) => s + (v.qualityRating * 0.35 + v.reliabilityRating * 0.35 + v.deliveryRating * 0.3),
          0
        ) / filteredVendors.length
      )
    : 0;

  const onTimeCount = filteredPerf.filter((p) => p.onTimeDelivery).length;
  const onTimeDeliveryPercent = filteredPerf.length
    ? Math.round((onTimeCount / filteredPerf.length) * 100)
    : filteredVendors.length
      ? Math.round(filteredVendors.reduce((s, v) => s + v.deliveryRating, 0) / filteredVendors.length)
      : 0;

  // Savings from quotation comparisons in filtered scope
  const groups = new Map();
  for (const q of quotations) {
    if (category && category !== 'All' && q.category !== category) continue;
    if (vendorId && vendorId !== 'All' && String(q.vendor?._id || q.vendor) !== vendorId) continue;
    const key = (q.comparisonGroup || q.productName).trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  let totalEstimatedSavings = 0;
  for (const items of groups.values()) {
    if (items.length > 1) {
      totalEstimatedSavings += scoreQuotationCandidates(items).savingsVsHighest;
    }
  }

  // Category-wise procurement
  const catMap = new Map();
  for (const po of filteredPOs) {
    const cat = po.vendor?.businessCategory || po.items?.[0]?.category || 'Other';
    catMap.set(cat, (catMap.get(cat) || 0) + (po.totalValue || 0));
  }
  const categoryBreakdown = Array.from(catMap.entries()).map(([name, value]) => ({ name, value }));

  // Monthly spending trends
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyMap = new Map();
  for (const po of filteredPOs) {
    const d = new Date(po.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const month = `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
    if (!monthlyMap.has(key)) monthlyMap.set(key, { key, month, spending: 0, orderCount: 0 });
    const row = monthlyMap.get(key);
    row.spending += po.totalValue || 0;
    row.orderCount += 1;
  }
  const monthlySpendingTrends = Array.from(monthlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  // Vendor quality trends (grouped by month)
  const qualMonthMap = new Map();
  for (const pr of filteredPerf) {
    const d = new Date(pr.recordDate);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const month = `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
    if (!qualMonthMap.has(key)) qualMonthMap.set(key, { key, month, sumQ: 0, sumR: 0, count: 0 });
    const row = qualMonthMap.get(key);
    row.sumQ += pr.qualityScore;
    row.sumR += pr.reliabilityScore;
    row.count += 1;
  }
  const vendorQualityTrends = Array.from(qualMonthMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((r) => ({
      month: r.month,
      avgQuality: Math.round(r.sumQ / r.count),
      avgReliability: Math.round(r.sumR / r.count),
    }));

  // Risk distribution
  const latestRiskByVendor = new Map();
  const filteredVendorIds = new Set(filteredVendors.map((v) => String(v._id)));
  for (const r of riskAssessments) {
    const vid = String(r.vendor?._id || r.vendor);
    if (!filteredVendorIds.has(vid)) continue;
    if (!latestRiskByVendor.has(vid)) latestRiskByVendor.set(vid, r);
  }
  const riskDistCounts = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  for (const r of latestRiskByVendor.values()) {
    riskDistCounts[r.riskCategory] = (riskDistCounts[r.riskCategory] || 0) + 1;
  }
  const riskDistribution = Object.entries(riskDistCounts).map(([name, value]) => ({ name, value }));

  return {
    summary: {
      totalSpending,
      avgVendorPerformance,
      totalEstimatedSavings,
      onTimeDeliveryPercent,
      poCount: filteredPOs.length,
      vendorCount: filteredVendors.length,
    },
    charts: {
      monthlySpendingTrends,
      vendorQualityTrends,
      categoryBreakdown,
      riskDistribution,
    },
    purchaseOrders: filteredPOs,
  };
};

const getAnalyticsData = async (req, res, next) => {
  try {
    const { startDate, endDate, category, vendorId } = req.query;
    const data = await buildAnalyticsDataset({ startDate, endDate, category, vendorId });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

const exportAnalyticsCsv = async (req, res, next) => {
  try {
    const { startDate, endDate, category, vendorId } = req.query;
    const data = await buildAnalyticsDataset({ startDate, endDate, category, vendorId });

    const header = [
      'PO Number',
      'Vendor',
      'Category',
      'Status',
      'Subtotal (INR)',
      'Tax (INR)',
      'Total Value (INR)',
      'Expected Delivery',
      'Actual Delivery',
      'Delay Days',
    ].join(',');

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = data.purchaseOrders.map((po) =>
      [
        escapeCsv(po.poNumber),
        escapeCsv(po.vendor?.companyName || 'Vendor'),
        escapeCsv(po.vendor?.businessCategory || ''),
        escapeCsv(po.status),
        po.subtotal || 0,
        po.taxTotal || 0,
        po.totalValue || 0,
        escapeCsv(po.expectedDeliveryDate ? new Date(po.expectedDeliveryDate).toISOString().split('T')[0] : ''),
        escapeCsv(po.actualDeliveryDate ? new Date(po.actualDeliveryDate).toISOString().split('T')[0] : ''),
        po.deliveryDelayDays || 0,
      ].join(',')
    );

    const csv = [header, ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="vendoriq-procurement-report.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardOverview,
  getAnalyticsData,
  exportAnalyticsCsv,
};
