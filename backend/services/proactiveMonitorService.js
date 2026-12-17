const MonitoringConfig = require('../models/MonitoringConfig');
const Contract = require('../models/Contract');
const PurchaseOrder = require('../models/PurchaseOrder');
const PerformanceRecord = require('../models/PerformanceRecord');
const Quotation = require('../models/Quotation');
const Vendor = require('../models/Vendor');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { executeTool } = require('../agents/toolRegistry');

let activeTimer = null;

const getOrCreateMonitoringConfig = async (company = 'NexaTech Manufacturing') => {
  let cfg = await MonitoringConfig.findOne({ company });
  if (!cfg) {
    cfg = await MonitoringConfig.create({ company });
  }
  return cfg;
};

const runProactiveMonitoringSweep = async ({
  company = 'NexaTech Manufacturing',
  triggeredBy = 'manual',
} = {}) => {
  const cfg = await getOrCreateMonitoringConfig(company);
  const rules = cfg.rules || {};
  const now = new Date();
  const findings = [];

  // 1. Check upcoming contract renewals & expired contracts -> Trigger Risk Agent
  const windowDays = rules.contractRenewalWindowDays ?? 30;
  const thresholdDate = new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000);
  const contracts = await Contract.find({ endDate: { $lte: thresholdDate } })
    .populate('vendor')
    .lean();

  for (const c of contracts) {
    if (!c.vendor) continue;
    const daysLeft = Math.ceil((new Date(c.endDate) - now) / (1000 * 60 * 60 * 24));
    const isExpired = daysLeft <= 0;

    await executeTool({
      agentId: 'risk_agent',
      agentName: 'Risk Intelligence Agent',
      toolName: 'assessVendorRisk',
      input: { vendorId: c.vendor._id, persist: false },
      missionCode: 'PROACTIVE-MONITOR',
    });

    const notif = await executeTool({
      agentId: 'proactive_monitor',
      agentName: 'Proactive Monitoring Agent',
      toolName: 'createNotification',
      input: {
        category: 'Contract Expiry',
        vendorId: c.vendor._id,
        vendorName: c.vendor.companyName,
        title: isExpired
          ? `Expired Contract Detected: ${c.vendor.companyName} (${c.contractNumber})`
          : `Contract Renewal Due in ${daysLeft}d: ${c.vendor.companyName}`,
        description: `Contract "${c.title}" ${
          isExpired ? `expired ${Math.abs(daysLeft)} days ago` : `expires in ${daysLeft} days`
        }.`,
        severity: isExpired ? 'high' : 'medium',
        recommendedAction: isExpired
          ? 'Freeze new POs and initiate emergency contract renewal.'
          : 'Schedule contract renewal & SLA review before expiration.',
      },
      missionCode: 'PROACTIVE-MONITOR',
    });

    findings.push({
      type: 'Contract Renewal',
      agentTriggered: 'Risk Intelligence Agent',
      vendorName: c.vendor.companyName,
      detail: notif.outputSummary,
    });
  }

  // 2. Check delayed Purchase Orders -> Trigger Execution Agent
  if (rules.checkDelayedPOs !== false) {
    const delayedPOs = await PurchaseOrder.find({
      $or: [
        { status: 'Delayed' },
        { status: { $in: ['Ordered', 'Shipped'] }, expectedDeliveryDate: { $lt: now } },
      ],
    })
      .populate('vendor')
      .lean();

    for (const po of delayedPOs) {
      if (!po.vendor) continue;
      const notif = await executeTool({
        agentId: 'proactive_monitor',
        agentName: 'Proactive Monitoring Agent',
        toolName: 'createNotification',
        input: {
          category: 'PO Delay',
          vendorId: po.vendor._id,
          vendorName: po.vendor.companyName,
          title: `Delayed Purchase Order: ${po.poNumber} (${po.vendor.companyName})`,
          description: `PO ${po.poNumber} expected on ${new Date(
            po.expectedDeliveryDate
          ).toLocaleDateString('en-IN')} is delayed.`,
          severity: 'high',
          recommendedAction: 'Escalate shipment tracking with supplier and evaluate backup stock.',
        },
        missionCode: 'PROACTIVE-MONITOR',
      });

      findings.push({
        type: 'Delayed PO',
        agentTriggered: 'Procurement Execution Agent',
        vendorName: po.vendor.companyName,
        detail: notif.outputSummary,
      });
    }
  }

  // 3. Declining vendor scores & 4. Increasing product complaints -> Trigger Performance Agent
  const vendors = await Vendor.find().lean();
  const minScore = rules.minPerformanceScoreThreshold ?? 72;
  const complaintThresh = rules.complaintsSpikeThreshold ?? 2;

  for (const v of vendors) {
    const records = await PerformanceRecord.find({ vendor: v._id }).sort({ recordDate: 1 }).lean();
    const composite = Math.round(v.qualityRating * 0.35 + v.reliabilityRating * 0.35 + v.deliveryRating * 0.3);

    let declining = composite < minScore;
    let complaintSpike = false;

    if (records.length >= 2) {
      const mid = Math.floor(records.length / 2);
      const earlyQ = records.slice(0, mid).reduce((s, r) => s + r.qualityScore, 0) / mid;
      const recentQ =
        records.slice(mid).reduce((s, r) => s + r.qualityScore, 0) / (records.length - mid);
      if (earlyQ - recentQ >= 8) declining = true;

      const latestComplaints = records[records.length - 1].complaintsCount || 0;
      if (latestComplaints >= complaintThresh) complaintSpike = true;
    }

    if (declining || complaintSpike) {
      await executeTool({
        agentId: 'performance_agent',
        agentName: 'Vendor Performance Agent',
        toolName: 'getVendorHistory',
        input: { vendorId: v._id },
        missionCode: 'PROACTIVE-MONITOR',
      });

      const notif = await executeTool({
        agentId: 'proactive_monitor',
        agentName: 'Proactive Monitoring Agent',
        toolName: 'createNotification',
        input: {
          category: 'Delivery Delay',
          vendorId: v._id,
          vendorName: v.companyName,
          title: `Performance Alert: ${v.companyName} (Score ${composite}/100)`,
          description: `${declining ? 'Declining performance trend detected. ' : ''}${
            complaintSpike ? 'Increasing product complaints recorded in recent deliveries.' : ''
          }`.trim(),
          severity: composite < 65 ? 'critical' : 'high',
          recommendedAction: 'Audit recent deliveries and qualify an alternate supplier.',
        },
        missionCode: 'PROACTIVE-MONITOR',
      });

      findings.push({
        type: complaintSpike ? 'Product Complaints Spike' : 'Declining Performance',
        agentTriggered: 'Vendor Performance Agent',
        vendorName: v.companyName,
        detail: notif.outputSummary,
      });
    }
  }

  // 5. Unusual quotation price changes -> Trigger Quotation & Risk Agents
  const spikeThresh = rules.priceSpikeThresholdPercent ?? 10;
  const quotes = await Quotation.find().populate('vendor').sort({ createdAt: 1 }).lean();
  const byVendorProd = new Map();
  for (const q of quotes) {
    if (!q.vendor) continue;
    const key = `${q.vendor._id}::${q.productName.toLowerCase()}`;
    if (!byVendorProd.has(key)) byVendorProd.set(key, []);
    byVendorProd.get(key).push(q);
  }

  for (const list of byVendorProd.values()) {
    if (list.length >= 2) {
      const prev = list[list.length - 2];
      const curr = list[list.length - 1];
      if (prev.unitPrice > 0) {
        const pct = ((curr.unitPrice - prev.unitPrice) / prev.unitPrice) * 100;
        if (pct >= spikeThresh) {
          const notif = await executeTool({
            agentId: 'proactive_monitor',
            agentName: 'Proactive Monitoring Agent',
            toolName: 'createNotification',
            input: {
              category: 'Price Spike',
              vendorId: curr.vendor._id,
              vendorName: curr.vendor.companyName,
              title: `Unusual Price Spike (+${pct.toFixed(1)}%): ${curr.vendor.companyName}`,
              description: `${curr.productName} rose from ₹${prev.unitPrice.toLocaleString(
                'en-IN'
              )} to ₹${curr.unitPrice.toLocaleString('en-IN')}.`,
              severity: pct >= 15 ? 'high' : 'medium',
              recommendedAction: 'Trigger Negotiation Agent to challenge price increase or re-source.',
            },
            missionCode: 'PROACTIVE-MONITOR',
          });

          findings.push({
            type: 'Unusual Quotation Change',
            agentTriggered: 'Quotation Analysis Agent',
            vendorName: curr.vendor.companyName,
            detail: notif.outputSummary,
          });
        }
      }
    }
  }

  const summary = {
    triggeredBy,
    scannedAt: now,
    findingsCount: findings.length,
    findings,
  };

  cfg.lastRunAt = now;
  cfg.lastRunSummary = summary;
  await cfg.save();

  await AgentExecutionLog.create({
    missionCode: 'PROACTIVE-MONITOR',
    agentId: 'proactive_monitor',
    agentName: 'Proactive Monitoring Scheduler',
    eventType: 'PROACTIVE_TRIGGER',
    status: 'Completed',
    message: `Proactive monitoring sweep (${triggeredBy}) completed: inspected contracts, POs, performance trends, complaints, and quotation spikes (${findings.length} condition(s) flagged).`,
  });

  return { config: cfg, summary };
};

const refreshMonitoringTimer = async () => {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  try {
    const cfg = await getOrCreateMonitoringConfig();
    if (!cfg.enabled) return;
    const ms = Math.max(1, Number(cfg.intervalMinutes) || 15) * 60 * 1000;
    activeTimer = setInterval(() => {
      runProactiveMonitoringSweep({ company: cfg.company, triggeredBy: 'scheduled' }).catch((e) => {
        console.warn('[VendorIQ Monitor] Scheduled sweep error:', e.message);
      });
    }, ms);
    if (activeTimer.unref) activeTimer.unref();
  } catch (err) {
    console.warn('[VendorIQ Monitor] Scheduler init skipped:', err.message);
  }
};

module.exports = {
  getOrCreateMonitoringConfig,
  runProactiveMonitoringSweep,
  refreshMonitoringTimer,
};
