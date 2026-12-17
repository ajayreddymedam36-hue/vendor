const Vendor = require('../models/Vendor');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const PerformanceRecord = require('../models/PerformanceRecord');
const RiskAssessment = require('../models/RiskAssessment');
const Notification = require('../models/Notification');
const Contract = require('../models/Contract');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { scoreQuotationCandidates } = require('../services/scoringEngine');
const { evaluateVendorRisk } = require('../services/riskEngine');
const { extractQuotationFromFile } = require('../services/quotationExtractor');
const { generateNegotiationDraft, saveNegotiationRecord } = require('../services/negotiationService');
const { createApprovalRequest } = require('../services/approvalService');

const TOOL_DEFINITIONS = {
  searchVendors: {
    name: 'searchVendors',
    description: 'Search vendors by product, category, status, or keyword.',
    allowedAgents: ['quotation_agent', 'performance_agent', 'risk_agent', 'execution_agent'],
    execute: async ({ queryText = '', category = '', minQuality = 0 } = {}) => {
      const filter = {};
      if (category) filter.businessCategory = category;
      if (minQuality > 0) filter.qualityRating = { $gte: minQuality };
      const vendors = await Vendor.find(filter).lean();
      const kw = queryText.toLowerCase().trim();
      const matched = kw
        ? vendors.filter((v) =>
            `${v.companyName} ${v.businessCategory} ${(v.productsSupplied || []).join(' ')}`
              .toLowerCase()
              .includes(kw)
          )
        : vendors;
      const list = matched.length > 0 ? matched : vendors;
      return {
        output: list,
        summary: `Found ${list.length} vendor(s)${category ? ` in ${category}` : ''}.`,
      };
    },
  },

  getVendorHistory: {
    name: 'getVendorHistory',
    description: 'Retrieve historical delivery, performance records, contracts, and past quotations for a vendor.',
    allowedAgents: ['performance_agent', 'risk_agent', 'negotiation_agent', 'execution_agent'],
    execute: async ({ vendorId }) => {
      if (!vendorId) throw new Error('vendorId is required for getVendorHistory');
      const [vendor, perfRecords, pos, quotes, contracts] = await Promise.all([
        Vendor.findById(vendorId).lean(),
        PerformanceRecord.find({ vendor: vendorId }).sort({ recordDate: 1 }).lean(),
        PurchaseOrder.find({ vendor: vendorId }).sort({ createdAt: -1 }).lean(),
        Quotation.find({ vendor: vendorId }).sort({ createdAt: -1 }).lean(),
        Contract.find({ vendor: vendorId }).lean(),
      ]);
      if (!vendor) throw new Error(`Vendor ${vendorId} not found`);

      const delayedCount = perfRecords.filter((p) => !p.onTimeDelivery || p.deliveryDelayDays > 0).length;
      const avgQuality = perfRecords.length
        ? Math.round(perfRecords.reduce((s, p) => s + p.qualityScore, 0) / perfRecords.length)
        : vendor.qualityRating;

      // Detect declining trend
      let trend = 'stable';
      if (perfRecords.length >= 2) {
        const mid = Math.floor(perfRecords.length / 2);
        const earlyAvg = perfRecords.slice(0, mid).reduce((s, x) => s + x.qualityScore, 0) / mid;
        const recentAvg =
          perfRecords.slice(mid).reduce((s, x) => s + x.qualityScore, 0) / (perfRecords.length - mid);
        if (earlyAvg - recentAvg >= 6) trend = 'declining';
        else if (recentAvg - earlyAvg >= 4) trend = 'improving';
      }

      return {
        output: {
          vendor,
          recordsCount: perfRecords.length,
          delayedCount,
          avgQuality,
          trend,
          perfRecords,
          purchaseOrdersCount: pos.length,
          quotationsCount: quotes.length,
          contracts,
        },
        summary: `${vendor.companyName}: ${perfRecords.length} history record(s), ${delayedCount} delayed, avg quality ${avgQuality}/100 (${trend} trend).`,
      };
    },
  },

  analyzeQuotation: {
    name: 'analyzeQuotation',
    description: 'Extract & validate quotation data from PDF/image file or inspect stored quotation completeness.',
    allowedAgents: ['quotation_agent'],
    execute: async ({ quotationId = null, filePath = null, mimeType = '', originalName = '', vendorId = null } = {}) => {
      if (filePath) {
        const extraction = await extractQuotationFromFile(filePath, mimeType, originalName);
        if (vendorId) {
          const saved = await Quotation.create({
            ...extraction.extracted,
            quotationNumber: `${extraction.extracted.quotationNumber}-${Math.floor(100 + Math.random() * 900)}`,
            vendor: vendorId,
            extractedFromPdf: true,
            extractionMethod: extraction.extractionMethod,
            pdfFilename: originalName,
            rawExtractedText: extraction.rawText.slice(0, 4000),
          });
          return {
            output: { saved, extraction },
            summary: `Extracted PDF "${originalName}" and saved quotation ${saved.quotationNumber} (₹${saved.unitPrice}/unit).`,
          };
        }
        return {
          output: extraction,
          summary: `Extracted "${originalName}" via ${extraction.extractionMethod}. Missing fields: ${
            extraction.extracted.missingFields.length ? extraction.extracted.missingFields.join(', ') : 'none'
          }.`,
        };
      }

      if (quotationId) {
        const q = await Quotation.findById(quotationId).populate('vendor').lean();
        if (!q) throw new Error('Quotation not found');
        return {
          output: q,
          summary: `Inspected ${q.quotationNumber} from ${q.vendor?.companyName}: ₹${q.unitPrice}/unit, ${q.deliveryDays}d delivery.`,
        };
      }
      throw new Error('Either filePath or quotationId is required for analyzeQuotation');
    },
  },

  compareQuotations: {
    name: 'compareQuotations',
    description: 'Retrieve matching vendor quotations, normalize quantities, detect price anomalies & missing fields, and compare.',
    allowedAgents: ['quotation_agent', 'negotiation_agent'],
    execute: async ({ productKeyword = '', quotationIds = [], quantity = null } = {}) => {
      const all = await Quotation.find({ status: { $ne: 'Pending' }, unitPrice: { $gt: 0 } })
        .populate('vendor')
        .sort({ createdAt: -1 })
        .lean();
      let pool = all;

      if (Array.isArray(quotationIds) && quotationIds.length > 0) {
        pool = all.filter((q) => quotationIds.map(String).includes(String(q._id)));
      } else if (productKeyword) {
        const kw = productKeyword.toLowerCase();
        const words = kw.split(/\s+/).filter((w) => w.length > 2);
        const matched = all.filter((q) => {
          const hay = `${q.productName} ${q.comparisonGroup || ''} ${q.category}`.toLowerCase();
          return hay.includes(kw) || words.some((w) => hay.includes(w));
        });
        if (matched.length > 0) {
          // Focus on the primary matched product group so apples-to-apples comparison works
          const primaryProduct = matched[0].productName;
          const sameProd = matched.filter((m) => m.productName === primaryProduct);
          pool = sameProd.length >= 2 ? sameProd : matched;
        }
      }

      if (pool.length === 0) {
        return {
          output: { found: false, quotations: [], missingInformation: ['No quotations found in database'] },
          summary: 'No matching quotations found in database.',
        };
      }

      const normalized = pool.map((q) => {
        const qty = quantity || q.quantity;
        const totalAmount = Math.round(qty * q.unitPrice * (1 + (q.taxPercent ?? 18) / 100));
        return { ...q, requestedQuantity: qty, quantity: qty, totalAmount };
      });

      const missingInfo = [];
      const priceAnomalies = [];
      const prices = normalized.map((q) => q.unitPrice).filter((p) => p > 0);
      const avgPrice = prices.reduce((s, p) => s + p, 0) / (prices.length || 1);

      for (const q of normalized) {
        if (q.missingFields?.length) {
          missingInfo.push(`${q.vendor?.companyName || 'Vendor'} (${q.quotationNumber}): missing ${q.missingFields.join(', ')}`);
        }
        if (avgPrice > 0 && ((q.unitPrice - avgPrice) / avgPrice) * 100 > 12) {
          priceAnomalies.push(
            `${q.vendor?.companyName} unit price ₹${q.unitPrice.toLocaleString('en-IN')} is >12% above peer average (₹${Math.round(avgPrice).toLocaleString('en-IN')}).`
          );
        }
      }

      const comparison = scoreQuotationCandidates(normalized);
      return {
        output: {
          found: true,
          productName: normalized[0].productName,
          quantity: normalized[0].quantity,
          quotations: normalized,
          comparison,
          missingInfo,
          priceAnomalies,
        },
        summary: `Compared ${normalized.length} quotations for "${normalized[0].productName}" (Qty ${normalized[0].quantity}). Lowest bid: ${comparison.cheapestOption?.vendorName} (₹${comparison.cheapestOption?.unitPrice.toLocaleString('en-IN')}/unit).`,
      };
    },
  },

  calculateVendorScore: {
    name: 'calculateVendorScore',
    description: 'Run deterministic 30/25/25/20 weighted vendor scoring across candidate quotations.',
    allowedAgents: ['performance_agent'],
    execute: async ({ quotations = [], productKeyword = '', quantity = null, weights = null } = {}) => {
      let candidates = quotations;
      if (!candidates || candidates.length === 0) {
        const all = await Quotation.find({ status: { $ne: 'Pending' }, unitPrice: { $gt: 0 } })
          .populate('vendor')
          .lean();
        const kw = (productKeyword || '').toLowerCase();
        const matched = kw
          ? all.filter((q) => `${q.productName} ${q.comparisonGroup || ''}`.toLowerCase().includes(kw))
          : all;
        const primary = matched[0]?.productName;
        candidates = (primary ? matched.filter((m) => m.productName === primary) : all.slice(0, 5)).map((q) =>
          quantity
            ? { ...q, quantity, totalAmount: Math.round(quantity * q.unitPrice * (1 + (q.taxPercent ?? 18) / 100)) }
            : q
        );
      }

      const result = scoreQuotationCandidates(candidates, weights || undefined);
      return {
        output: result,
        summary: result.bestOption
          ? `Ranked ${result.ranked.length} vendors. Top score: ${result.bestOption.vendorName} (${result.bestOption.scores.finalScore}/100).`
          : 'No candidates available for scoring.',
      };
    },
  },

  assessVendorRisk: {
    name: 'assessVendorRisk',
    description: 'Evaluate deterministic historical risk score (0-100), risk indicators, and preliminary status for a vendor.',
    allowedAgents: ['risk_agent', 'execution_agent'],
    execute: async ({ vendorId, persist = true } = {}) => {
      if (!vendorId) throw new Error('vendorId is required for assessVendorRisk');
      const result = await evaluateVendorRisk(vendorId);
      if (!result) throw new Error('Vendor not found for risk assessment');

      if (persist) {
        await RiskAssessment.create({
          vendor: result.vendor,
          riskScore: result.riskScore,
          riskCategory: result.riskCategory,
          isPreliminary: result.isPreliminary,
          historyCount: result.historyCount,
          indicators: result.indicators,
          explanation: result.explanation,
          recommendedAction: result.recommendedAction,
          evaluatedAt: result.evaluatedAt,
        });
      }

      return {
        output: result,
        summary: `${result.vendorName}: ${result.riskCategory} Risk (${result.riskScore}/100${
          result.isPreliminary ? ', Preliminary' : ''
        }) — ${result.indicators.length} indicator(s).`,
      };
    },
  },

  calculatePotentialSavings: {
    name: 'calculatePotentialSavings',
    description: 'Calculate total order cost and savings vs average and highest bids in INR.',
    allowedAgents: ['quotation_agent', 'performance_agent', 'negotiation_agent'],
    execute: async ({ quotations = [], selectedQuotationId = null, targetPrice = null, quantity = null } = {}) => {
      if (!quotations.length) {
        return {
          output: { savingsVsHighest: 0, savingsVsAverage: 0, negotiationSavings: 0 },
          summary: 'No quotations supplied for savings calculation.',
        };
      }
      const selected =
        quotations.find((q) => String(q._id || q.quotationId) === String(selectedQuotationId)) || quotations[0];
      const qty = quantity || selected.quantity || 1;
      const taxFactor = 1 + (selected.taxPercent ?? 18) / 100;
      const selectedTotal = Math.round(qty * selected.unitPrice * taxFactor);
      const totals = quotations.map((q) => Math.round(qty * q.unitPrice * (1 + (q.taxPercent ?? 18) / 100)));
      const maxTotal = Math.max(...totals);
      const avgTotal = Math.round(totals.reduce((s, v) => s + v, 0) / totals.length);
      const negotiatedTotal = targetPrice ? Math.round(qty * targetPrice * taxFactor) : selectedTotal;

      return {
        output: {
          quantity: qty,
          selectedTotal,
          maxTotal,
          avgTotal,
          savingsVsHighest: Math.max(0, maxTotal - selectedTotal),
          savingsVsAverage: avgTotal - selectedTotal,
          negotiationSavings: Math.max(0, selectedTotal - negotiatedTotal),
        },
        summary: `Selected total: ₹${selectedTotal.toLocaleString('en-IN')}. Saves ₹${Math.max(
          0,
          maxTotal - selectedTotal
        ).toLocaleString('en-IN')} vs highest quote${
          targetPrice ? ` (+₹${Math.max(0, selectedTotal - negotiatedTotal).toLocaleString('en-IN')} if target price achieved)` : ''
        }.`,
      };
    },
  },

  generateNegotiationMessage: {
    name: 'generateNegotiationMessage',
    description: 'Generate and save a negotiation strategy & draft vendor email (never sends without human approval).',
    allowedAgents: ['negotiation_agent'],
    execute: async ({ vendorId, quotationId = null, currentPrice, targetPrice, previousPrice = null, tone = 'Collaborative', userId = null } = {}) => {
      const draft = await generateNegotiationDraft({
        vendorId,
        quotationId,
        currentPrice,
        targetPrice,
        previousPrice,
        tone,
      });

      const saved = await saveNegotiationRecord(
        {
          vendorId,
          quotationId,
          productName: draft.productName,
          currentPrice: draft.currentPrice,
          targetPrice: draft.targetPrice,
          previousPrice: draft.previousPrice,
          tone: draft.tone,
          generatedMessage: draft.generatedMessage,
          finalMessage: draft.generatedMessage,
          confirmedByUser: false,
        },
        userId
      );

      return {
        output: { draft, savedNegotiationId: saved._id },
        summary: `Generated ${draft.tone} negotiation draft for ${draft.vendor.companyName} targeting ₹${draft.targetPrice.toLocaleString(
          'en-IN'
        )}/unit (${draft.discountPercent}% reduction). Saved as Draft (requires human approval to send).`,
      };
    },
  },

  createPurchaseOrderDraft: {
    name: 'createPurchaseOrderDraft',
    description: 'Create a guarded Purchase Order draft (Pending Approval) with duplicate-PO prevention.',
    allowedAgents: ['execution_agent'],
    execute: async ({
      vendorId,
      quotationId = null,
      productName,
      category = 'Electronics',
      quantity,
      unitPrice,
      taxPercent = 18,
      deliveryDays = 7,
      paymentTerms = 'Net 30',
      notes = '',
      missionId = null,
      userId = null,
    }) => {
      const vendor = await Vendor.findById(vendorId);
      if (!vendor) throw new Error('Vendor not found for PO creation');
      if (vendor.status === 'Blacklisted' || vendor.status === 'Inactive') {
        throw new Error(`Vendor ${vendor.companyName} is ${vendor.status} and ineligible for PO creation.`);
      }

      // Duplicate PO protection: check if an active/pending PO for same vendor + product + qty already exists within last 30 mins (or linked to same mission)
      const recentCutoff = new Date(Date.now() - 30 * 60 * 1000);
      const duplicate = await PurchaseOrder.findOne({
        vendor: vendorId,
        status: { $in: ['Draft', 'Pending Approval'] },
        'items.productName': productName,
        'items.quantity': quantity,
        createdAt: { $gte: recentCutoff },
      }).lean();

      if (duplicate) {
        return {
          output: { purchaseOrder: duplicate, deduplicated: true },
          summary: `Duplicate PO prevented: reused existing pending PO ${duplicate.poNumber} for ${quantity} × ${productName}.`,
        };
      }

      const expectedDeliveryDate = new Date(Date.now() + (Number(deliveryDays) || 7) * 24 * 60 * 60 * 1000);
      const po = await PurchaseOrder.create({
        poNumber: `PO-NT-${Date.now().toString().slice(-6)}`,
        vendor: vendor._id,
        quotation: quotationId || null,
        items: [{ productName, category, quantity, unitPrice, taxPercent }],
        expectedDeliveryDate,
        paymentTerms: paymentTerms || vendor.paymentTerms,
        status: 'Pending Approval',
        createdBy: userId,
        notes: notes || `Drafted by Procurement Execution Agent${missionId ? ` (Mission ${missionId})` : ''}.`,
        isDemoData: false,
      });

      const populated = await PurchaseOrder.findById(po._id).populate('vendor').lean();
      return {
        output: { purchaseOrder: populated, deduplicated: false },
        summary: `Created PO draft ${po.poNumber} for ${vendor.companyName} worth ₹${Number(po.totalValue).toLocaleString(
          'en-IN'
        )} (Status: Pending Approval).`,
      };
    },
  },

  createNotification: {
    name: 'createNotification',
    description: 'Create a smart procurement alert notification in MongoDB (deduplicated for open alerts).',
    allowedAgents: ['risk_agent', 'execution_agent', 'proactive_monitor'],
    execute: async ({ category, vendorId = null, vendorName = 'System', title, description, severity = 'medium', recommendedAction }) => {
      const existing = await Notification.findOne({
        category,
        vendor: vendorId,
        title,
        isResolved: false,
      }).lean();
      if (existing) {
        return {
          output: { notification: existing, deduplicated: true },
          summary: `Alert already open: "${title}".`,
        };
      }

      const notif = await Notification.create({
        category,
        vendor: vendorId,
        vendorName,
        title,
        description,
        severity,
        recommendedAction,
        alertDate: new Date(),
      });
      return {
        output: { notification: notif, deduplicated: false },
        summary: `Created ${severity.toUpperCase()} alert: "${title}".`,
      };
    },
  },

  updatePurchaseOrderStatus: {
    name: 'updatePurchaseOrderStatus',
    description: 'Update PO status (requires an Approved ApprovalRequest for financial/external transitions).',
    allowedAgents: ['execution_agent'],
    execute: async ({ purchaseOrderId, status, approvalRequestId = null, approvalNotes = '' }) => {
      const protectedStatuses = ['Approved', 'Ordered', 'Cancelled'];
      if (protectedStatuses.includes(status)) {
        if (!approvalRequestId) {
          throw new Error(`Authorization bypass blocked: human approval is required to set PO status to ${status}.`);
        }
        const apr = await ApprovalRequest.findById(approvalRequestId).lean();
        if (!apr || apr.status !== 'Approved') {
          throw new Error(`Authorization bypass blocked: ApprovalRequest is not Approved.`);
        }
      }

      const po = await PurchaseOrder.findByIdAndUpdate(
        purchaseOrderId,
        { status, ...(approvalNotes ? { approvalNotes } : {}) },
        { new: true }
      ).lean();
      if (!po) throw new Error('Purchase order not found');

      return {
        output: po,
        summary: `Updated PO ${po.poNumber} status to ${status}.`,
      };
    },
  },
};

const executeTool = async ({
  agentId,
  agentName,
  toolName,
  input = {},
  missionId = null,
  missionCode = 'DIRECT',
  attempt = 1,
}) => {
  const tool = TOOL_DEFINITIONS[toolName];
  if (!tool) {
    throw new Error(`Unknown tool "${toolName}"`);
  }
  if (!tool.allowedAgents.includes(agentId)) {
    throw new Error(`Permission denied: Agent "${agentId}" is not authorized to call tool "${toolName}".`);
  }

  const start = Date.now();
  try {
    const { output, summary } = await tool.execute(input);
    const durationMs = Date.now() - start;

    await AgentExecutionLog.create({
      mission: missionId,
      missionCode,
      agentId,
      agentName,
      eventType: 'TOOL_CALL',
      status: 'Running',
      toolName,
      toolInput: input,
      toolOutputSummary: summary,
      message: `${agentName} executed ${toolName}(): ${summary}`,
      attempt,
      durationMs,
    });

    return {
      toolName,
      input,
      output,
      outputSummary: summary,
      status: 'success',
      error: '',
      durationMs,
      calledAt: new Date(),
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    await AgentExecutionLog.create({
      mission: missionId,
      missionCode,
      agentId,
      agentName,
      eventType: 'TOOL_CALL',
      status: 'Failed',
      toolName,
      toolInput: input,
      toolOutputSummary: '',
      message: `${agentName} tool ${toolName}() failed: ${err.message}`,
      attempt,
      durationMs,
    });
    throw err;
  }
};

const listToolCatalog = () =>
  Object.values(TOOL_DEFINITIONS).map((t) => ({
    name: t.name,
    description: t.description,
    allowedAgents: t.allowedAgents,
  }));

module.exports = {
  TOOL_DEFINITIONS,
  executeTool,
  listToolCatalog,
};
