const Vendor = require('../models/Vendor');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const PerformanceRecord = require('../models/PerformanceRecord');
const RiskAssessment = require('../models/RiskAssessment');
const Contract = require('../models/Contract');
const { scoreQuotationCandidates } = require('./scoringEngine');
const { generateLlmResponse } = require('./llmService');
const { recallMemoriesWithContext, retainMemoryWithStatus } = require('./agentMemoryService');
const { extractSelectiveMemories } = require('./memoryExtractorService');

// 1. Vendor Search
const searchVendors = async ({ queryText = '', category = null, minQuality = 0 } = {}) => {
  const filter = {};
  if (category) filter.businessCategory = category;
  if (minQuality > 0) filter.qualityRating = { $gte: minQuality };
  const vendors = await Vendor.find(filter).lean();

  const words = queryText
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['find', 'show', 'vendor', 'vendors', 'supplier', 'suppliers', 'cheapest', 'best', 'the', 'for', 'with'].includes(w));

  let matched = vendors;
  if (words.length > 0) {
    const filtered = vendors.filter((v) => {
      const hay = `${v.companyName} ${v.vendorName} ${v.businessCategory} ${(v.productsSupplied || []).join(' ')}`.toLowerCase();
      return words.some((w) => hay.includes(w));
    });
    if (filtered.length > 0) matched = filtered;
  }

  return matched.map((v) => ({
    id: v._id,
    companyName: v.companyName,
    category: v.businessCategory,
    status: v.status,
    qualityRating: v.qualityRating,
    reliabilityRating: v.reliabilityRating,
    deliveryRating: v.deliveryRating,
    compositePerformance: Math.round(v.qualityRating * 0.35 + v.reliabilityRating * 0.35 + v.deliveryRating * 0.3),
    contractExpiry: v.contractExpiry,
    productsSupplied: v.productsSupplied,
  }));
};

// 2. Quotation Comparison
const compareQuotations = async ({ productKeyword = '', limit = 3 } = {}) => {
  const allQuotes = await Quotation.find({ status: { $ne: 'Pending' }, unitPrice: { $gt: 0 } })
    .populate('vendor')
    .sort({ createdAt: -1 })
    .lean();
  let targetQuotes = allQuotes;

  if (productKeyword) {
    const kw = productKeyword.toLowerCase();
    const filtered = allQuotes.filter(
      (q) =>
        q.productName.toLowerCase().includes(kw) ||
        (q.comparisonGroup || '').toLowerCase().includes(kw) ||
        (q.vendor?.companyName || '').toLowerCase().includes(kw)
    );
    if (filtered.length > 0) targetQuotes = filtered;
  } else {
    targetQuotes = allQuotes.slice(0, limit);
  }

  if (targetQuotes.length === 0) {
    return { found: false, quotations: [], comparison: null };
  }

  const comparison = scoreQuotationCandidates(targetQuotes);
  return { found: true, quotations: targetQuotes, comparison };
};

// 3. Performance Analysis
const analyzePerformance = async ({ vendorKeyword = '' } = {}) => {
  const vendors = await Vendor.find().lean();
  const perf = await PerformanceRecord.find().populate('vendor').lean();

  const stats = vendors.map((v) => {
    const records = perf.filter((p) => String(p.vendor?._id || p.vendor) === String(v._id));
    const total = records.length;
    const delayed = records.filter((r) => !r.onTimeDelivery || r.deliveryDelayDays > 0).length;
    const avgDelay =
      total > 0 ? Number((records.reduce((s, r) => s + (r.deliveryDelayDays || 0), 0) / total).toFixed(1)) : v.deliveryStats?.avgDelayDays || 0;
    const composite = Math.round(v.qualityRating * 0.35 + v.reliabilityRating * 0.35 + v.deliveryRating * 0.3);
    return {
      vendorId: v._id,
      companyName: v.companyName,
      category: v.businessCategory,
      status: v.status,
      qualityRating: v.qualityRating,
      reliabilityRating: v.reliabilityRating,
      deliveryRating: v.deliveryRating,
      compositeScore: composite,
      recordsCount: total,
      delayedCount: delayed,
      delayRatePercent: total > 0 ? Math.round((delayed / total) * 100) : Math.max(0, 100 - v.deliveryRating),
      avgDelayDays: avgDelay,
    };
  });

  stats.sort((a, b) => b.compositeScore - a.compositeScore);

  if (vendorKeyword) {
    const kw = vendorKeyword.toLowerCase();
    const specific = stats.filter((s) => s.companyName.toLowerCase().includes(kw));
    return { all: stats, matched: specific };
  }
  return { all: stats, matched: stats };
};

// 4. Risk Analysis
const analyzeRisks = async () => {
  const assessments = await RiskAssessment.find().populate('vendor').sort({ evaluatedAt: -1 }).lean();
  const latestByVendor = new Map();
  for (const a of assessments) {
    const id = String(a.vendor?._id || a.vendor);
    if (!latestByVendor.has(id)) latestByVendor.set(id, a);
  }
  const list = Array.from(latestByVendor.values()).sort((a, b) => b.riskScore - a.riskScore);
  return list;
};

// 5. Savings Calculation
const calculateSavings = async ({ targetVendorName = '', productKeyword = '', quantityOverride = null } = {}) => {
  const quotes = await Quotation.find({ status: { $ne: 'Pending' }, unitPrice: { $gt: 0 } })
    .populate('vendor')
    .lean();
  if (quotes.length === 0) return { found: false };

  let scoped = quotes;
  if (productKeyword) {
    const kw = productKeyword.toLowerCase();
    const filtered = quotes.filter(
      (q) => q.productName.toLowerCase().includes(kw) || (q.comparisonGroup || '').toLowerCase().includes(kw)
    );
    if (filtered.length > 0) scoped = filtered;
  }

  let targetQuote = null;
  if (targetVendorName) {
    const tv = targetVendorName.toLowerCase();
    targetQuote = scoped.find((q) => (q.vendor?.companyName || '').toLowerCase().includes(tv));
  }

  if (!targetQuote) {
    const scored = scoreQuotationCandidates(scoped);
    targetQuote = scoped.find((q) => String(q._id) === String(scored.bestOption?.quotationId)) || scoped[0];
  }

  const peers = scoped.filter((q) => q.productName.toLowerCase() === targetQuote.productName.toLowerCase());
  const pool = peers.length > 1 ? peers : scoped;

  const qty = quantityOverride || targetQuote.quantity;
  const targetTotal = Math.round(qty * targetQuote.unitPrice * (1 + (targetQuote.taxPercent ?? 18) / 100));
  const totals = pool.map((q) => Math.round(qty * q.unitPrice * (1 + (q.taxPercent ?? 18) / 100)));
  const avgTotal = Math.round(totals.reduce((s, v) => s + v, 0) / totals.length);
  const maxTotal = Math.max(...totals);

  return {
    found: true,
    vendorName: targetQuote.vendor?.companyName || 'Selected Vendor',
    productName: targetQuote.productName,
    quantity: qty,
    unitPrice: targetQuote.unitPrice,
    targetTotal,
    avgTotal,
    maxTotal,
    savingsVsAverage: avgTotal - targetTotal,
    savingsVsHighest: maxTotal - targetTotal,
  };
};

// 6. Recommendation Generation
const generateRecommendation = async ({ productKeyword = '', quantity = null } = {}) => {
  const allQuotes = await Quotation.find({ status: { $ne: 'Pending' }, unitPrice: { $gt: 0 } })
    .populate('vendor')
    .lean();
  let pool = allQuotes;
  if (productKeyword) {
    const kw = productKeyword.toLowerCase();
    const matched = allQuotes.filter(
      (q) =>
        q.productName.toLowerCase().includes(kw) ||
        (q.comparisonGroup || '').toLowerCase().includes(kw) ||
        q.category.toLowerCase().includes(kw)
    );
    if (matched.length > 0) pool = matched;
  }

  if (pool.length === 0) {
    return { found: false };
  }

  // Group to most relevant product if pool spans multiple products
  const firstProduct = pool[0].productName;
  const productPool = pool.filter((q) => q.productName === firstProduct);
  const candidates = (productPool.length >= 2 ? productPool : pool).map((q) =>
    quantity ? { ...q, quantity, totalAmount: Math.round(quantity * q.unitPrice * (1 + (q.taxPercent ?? 18) / 100)) } : q
  );

  const scored = scoreQuotationCandidates(candidates);
  return { found: true, productName: firstProduct, quantity: quantity || candidates[0].quantity, ...scored };
};

// Main grounded NL query handler integrated with Hindsight Recall & Selective Retain
const handleProcurementQuery = async (question, user = null) => {
  const q = (question || '').trim();
  const ql = q.toLowerCase();
  const company = user?.company || 'NexaTech Manufacturing';
  const userId = user?._id || null;

  if (!q) {
    return {
      intent: 'empty',
      answer: 'Please ask a question about vendors, quotations, delivery performance, savings, or risks.',
      evidence: [],
      metrics: {},
      suggestedActions: [],
      recalledMemories: [],
      retainedMemories: [],
      memoryStatus: { hindsightAvailable: false, fallbackUsed: false },
      mode: 'deterministic-grounded',
    };
  }

  const allVendors = await Vendor.find().lean();
  const mentionedVendor = allVendors.find((v) => {
    const parts = v.companyName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    return ql.includes(v.companyName.toLowerCase()) || (parts[0] && ql.includes(parts[0]));
  });

  const qtyMatch = ql.match(/\b(\d{1,5})\s+(?:units?|pcs|pieces|laptops?|boxes?|boards?|sensors?|items?)/i);
  const requestedQty = qtyMatch ? Number(qtyMatch[1]) : null;

  const productKeywords = ['laptop', 'pcb', 'controller', 'box', 'carton', 'steel', 'fastener', 'freight', 'toner', 'paper', 'sensor', 'monitor', 'printer'];
  const mentionedProduct = productKeywords.find((pk) => ql.includes(pk)) || '';

  // Step 1: Hindsight RECALL before generating response (isolated per user & company)
  const recallBundle = await recallMemoriesWithContext({
    company,
    userId,
    query: q,
    productKeyword: mentionedProduct,
    vendorIds: mentionedVendor ? [mentionedVendor._id] : [],
    limit: 6,
  });
  const recalledMemories = recallBundle.memories || [];
  const memoryHints = recallBundle.hints || {};
  const memoryStatus = recallBundle.retrievalStatus || {};

  // Step 2: Detect whether the message contains durable preferences/decisions to selectively retain
  const candidateMemories = extractSelectiveMemories(q, { knownVendors: allVendors });

  let intent = 'general';
  let groundedFacts = {};
  let deterministicAnswer = '';
  let evidence = [];
  let metrics = {};
  let suggestedActions = [];

  const isPureStatementWithNoQuery =
    candidateMemories.length > 0 &&
    !/\?$/.test(q) &&
    !/^(find|show|compare|which|what|who|how|explain|list|recommend|get|search)\b/i.test(q);

  if (isPureStatementWithNoQuery) {
    intent = 'memory_retained';
    deterministicAnswer = candidateMemories
      .map((c) => `Noted and recorded: ${c.summary}`)
      .join('\n');
    evidence = candidateMemories.map((c) => ({
      label: c.title,
      value: c.structuredData?.budgetInr
        ? `₹${c.structuredData.budgetInr.toLocaleString('en-IN')}`
        : c.vendorName || c.productName || 'Saved Preference',
    }));
    metrics = { extractedMemoriesCount: candidateMemories.length };
    suggestedActions = ['Find laptops for my company.', 'Which vendor did I select previously and why?'];
    groundedFacts = { candidateMemories };
  } else if (
    /(?:which|what|who).*(?:select|chose|picked|chosen).*(?:previous|earlier|before|last)|why.*select|previous.*(?:vendor|selection|decision)|(?:my|current)\s+(?:budget|preference|preferred)/i.test(
      ql
    )
  ) {
    intent = 'memory_recall';
    const isBudgetAsk = /budget|limit|price cap/i.test(ql);
    const isSelectionAsk = /select|chose|picked|chosen|why/i.test(ql);

    if (isBudgetAsk && memoryHints.activeBudgetInr) {
      deterministicAnswer = `Your current active unit budget is ₹${memoryHints.activeBudgetInr.toLocaleString(
        'en-IN'
      )} based on your saved procurement context.`;
      evidence = [
        { label: 'Active Budget Ceiling', value: `₹${memoryHints.activeBudgetInr.toLocaleString('en-IN')}` },
        { label: 'Memory Source', value: memoryStatus.primarySource },
      ];
      metrics = { activeBudgetInr: memoryHints.activeBudgetInr };
      suggestedActions = ['Find laptops for my company.'];
      groundedFacts = { activeBudgetInr: memoryHints.activeBudgetInr, recalledMemories };
    } else if (isSelectionAsk && memoryHints.vendorSelections?.length > 0) {
      const latest = memoryHints.vendorSelections[0];
      deterministicAnswer = `Previously, you selected **${latest.vendorName}**${
        latest.reason ? ` because ${latest.reason}` : ''
      }.`;
      evidence = memoryHints.vendorSelections.slice(0, 3).map((s) => ({
        label: s.vendorName,
        value: s.reason || 'Recorded selection decision',
      }));
      metrics = { recalledSelections: memoryHints.vendorSelections.length };
      suggestedActions = ['Compare quotations', 'Open Agent Activity History -> Agent Memory'];
      groundedFacts = { latestSelection: latest, recalledMemories };
    } else if (recalledMemories.length > 0 && !isSelectionAsk && !isBudgetAsk) {
      deterministicAnswer =
        `Here are your relevant saved procurement preferences:\n` +
        recalledMemories.map((m) => `• ${m.title}: ${m.summary || m.text}`).join('\n');
      evidence = recalledMemories.slice(0, 4).map((m) => ({
        label: m.title,
        value: m.source || memoryStatus.primarySource,
      }));
      groundedFacts = { recalledMemories };
    } else {
      deterministicAnswer =
        'No matching personal preference or previous vendor selection memory was found for your account.';
      evidence = [{ label: 'Memory Source', value: memoryStatus.primarySource || 'none' }];
      suggestedActions = ['Tell me your preferred vendor or budget to remember it for future queries.'];
      groundedFacts = { recalledMemories: [] };
    }
  } else if (/expir|contract|renewal/.test(ql)) {
    intent = 'expiring_contracts';
    const now = new Date();
    const soonThreshold = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const contracts = await Contract.find().populate('vendor').sort({ endDate: 1 }).lean();
    const expiring = contracts.filter((c) => new Date(c.endDate) <= soonThreshold);

    if (expiring.length === 0) {
      deterministicAnswer = 'There are no vendor contracts expiring within the next 60 days in the current database.';
    } else {
      deterministicAnswer = `Found ${expiring.length} vendor contract(s) expired or expiring within 60 days:\n` +
        expiring
          .map((c) => {
            const daysLeft = Math.ceil((new Date(c.endDate) - now) / (1000 * 60 * 60 * 24));
            const statusText = daysLeft < 0 ? `expired ${Math.abs(daysLeft)} days ago` : `expires in ${daysLeft} days`;
            return `• ${c.vendor?.companyName || 'Vendor'} (${c.contractNumber}): ${statusText} on ${new Date(
              c.endDate
            ).toLocaleDateString('en-IN')} — Annual Value ₹${Number(c.annualValue || 0).toLocaleString('en-IN')}.`;
          })
          .join('\n');
    }
    evidence = expiring.map((c) => ({
      label: c.vendor?.companyName || c.contractNumber,
      value: `${c.status} · Ends ${new Date(c.endDate).toLocaleDateString('en-IN')}`,
    }));
    metrics = { expiringContractsCount: expiring.length };
    suggestedActions = ['Review renewal terms in Risk Intelligence', 'Initiate renegotiation before contract lapse'];
    groundedFacts = { expiring };
  } else if (/delay|late|unreliable|delivery/.test(ql) && !/compare|select|recommend|cheapest/.test(ql)) {
    intent = 'delivery_delays';
    const perf = await analyzePerformance();
    const highDelay = perf.all.filter((v) => v.delayRatePercent >= 25 || v.deliveryRating < 75);
    if (highDelay.length === 0) {
      deterministicAnswer = 'No vendors currently exceed the 25% delivery delay threshold.';
    } else {
      deterministicAnswer =
        `${highDelay.length} vendor(s) show elevated delivery delays based on recorded delivery history:\n` +
        highDelay
          .map(
            (v) =>
              `• ${v.companyName}: ${v.delayRatePercent}% late rate (${v.delayedCount}/${v.recordsCount} orders), avg delay ${v.avgDelayDays} days, Delivery Rating ${v.deliveryRating}/100.`
          )
          .join('\n');
    }
    evidence = highDelay.map((v) => ({
      label: v.companyName,
      value: `${v.delayRatePercent}% delayed · Avg ${v.avgDelayDays}d late`,
    }));
    metrics = { flaggedVendors: highDelay.length };
    suggestedActions = ['Run Risk Intelligence Scan', 'Shift upcoming orders to higher-reliability backup vendors'];
    groundedFacts = { highDelay };
  } else if (/low score|why.*score|explain.*vendor|score/.test(ql) && mentionedVendor) {
    intent = 'explain_vendor_score';
    const perf = await analyzePerformance({ vendorKeyword: mentionedVendor.companyName });
    const target = perf.matched[0];
    const quotes = await Quotation.find({ vendor: mentionedVendor._id }).populate('vendor').lean();
    const risk = await RiskAssessment.findOne({ vendor: mentionedVendor._id }).sort({ evaluatedAt: -1 }).lean();

    if (!target) {
      deterministicAnswer = `Insufficient records found to explain scoring for ${mentionedVendor.companyName}.`;
    } else {
      const reasons = [];
      if (target.deliveryRating < 75) reasons.push(`low delivery rating (${target.deliveryRating}/100 with ${target.delayRatePercent}% delayed deliveries)`);
      if (target.qualityRating < 78) reasons.push(`lower quality rating (${target.qualityRating}/100)`);
      if (target.reliabilityRating < 75) reasons.push(`reliability score of ${target.reliabilityRating}/100`);
      if (mentionedVendor.status === 'Probation') reasons.push('currently on Probation status');
      if (!mentionedVendor.documentsComplete) reasons.push(`missing compliance docs (${mentionedVendor.missingDocuments?.join(', ')})`);

      deterministicAnswer = `${mentionedVendor.companyName} has a composite performance score of ${target.compositeScore}/100 (Quality: ${target.qualityRating}, Reliability: ${target.reliabilityRating}, Delivery: ${target.deliveryRating}). `;
      deterministicAnswer += reasons.length
        ? `Key drivers lowering its score: ${reasons.join('; ')}.`
        : 'It maintains balanced metrics across quality, reliability, and delivery.';
      if (risk) {
        deterministicAnswer += ` Latest Risk Assessment: ${risk.riskCategory} (${risk.riskScore}/100) — ${risk.explanation}`;
      }
      evidence = [
        { label: 'Composite Performance', value: `${target.compositeScore}/100` },
        { label: 'Delivery Delay Rate', value: `${target.delayRatePercent}% (${target.delayedCount}/${target.recordsCount})` },
        ...(risk ? [{ label: 'Risk Score', value: `${risk.riskScore}/100 (${risk.riskCategory})` }] : []),
      ];
      metrics = { compositeScore: target.compositeScore, riskScore: risk?.riskScore ?? null, quotesCount: quotes.length };
      suggestedActions = ['Open Vendor Profile for full audit trail', 'Evaluate alternative suppliers in AI Recommendations'];
      groundedFacts = { target, risk };
    }
  } else if (/save|saving|cost reduction/.test(ql)) {
    intent = 'savings_calculation';
    const sav = await calculateSavings({
      targetVendorName: mentionedVendor?.companyName || '',
      productKeyword: mentionedProduct,
      quantityOverride: requestedQty,
    });
    if (!sav.found) {
      deterministicAnswer = 'No quotations found in the database to calculate potential savings.';
    } else {
      deterministicAnswer =
        `For ${sav.quantity} units of "${sav.productName}" using ${sav.vendorName} (₹${sav.unitPrice.toLocaleString(
          'en-IN'
        )}/unit, total ₹${sav.targetTotal.toLocaleString('en-IN')} incl. GST):\n` +
        `• Savings vs. Highest Quotation (₹${sav.maxTotal.toLocaleString('en-IN')}): ₹${sav.savingsVsHighest.toLocaleString('en-IN')}\n` +
        `• Savings vs. Market Average Quote (₹${sav.avgTotal.toLocaleString('en-IN')}): ${
          sav.savingsVsAverage >= 0
            ? `₹${sav.savingsVsAverage.toLocaleString('en-IN')}`
            : `₹${Math.abs(sav.savingsVsAverage).toLocaleString('en-IN')} premium for higher reliability/quality`
        }.`;
      evidence = [
        { label: 'Selected Vendor Total', value: `₹${sav.targetTotal.toLocaleString('en-IN')}` },
        { label: 'Highest Alternative', value: `₹${sav.maxTotal.toLocaleString('en-IN')}` },
        { label: 'Savings vs Highest', value: `₹${sav.savingsVsHighest.toLocaleString('en-IN')}` },
      ];
      metrics = sav;
      suggestedActions = ['Open What-If Simulator', 'Draft Negotiation Message for further discount'];
      groundedFacts = sav;
    }
  } else if (/compare.*quotation|latest.*quotation|quotations/.test(ql)) {
    intent = 'compare_quotations';
    const res = await compareQuotations({ productKeyword: mentionedProduct, limit: 3 });
    if (!res.found) {
      deterministicAnswer = 'No quotations are currently stored in the database.';
    } else {
      const { ranked, bestOption, cheapestOption, savingsVsHighest } = res.comparison;
      deterministicAnswer =
        `Compared ${ranked.length} quotation(s):\n` +
        ranked
          .map(
            (r, idx) =>
              `${idx + 1}. ${r.vendorName} (${r.productName}) — ₹${r.unitPrice.toLocaleString(
                'en-IN'
              )}/unit, ${r.deliveryDays}d delivery, Quality ${r.scores.qualityScore}/100, VendorIQ Score: ${r.scores.finalScore}/100`
          )
          .join('\n') +
        `\n\nBest Overall Recommendation: ${bestOption.vendorName} (${bestOption.scores.finalScore}/100). Cheapest Quote: ${cheapestOption.vendorName} (₹${cheapestOption.unitPrice.toLocaleString(
          'en-IN'
        )}/unit). Potential savings vs. highest bid: ₹${savingsVsHighest.toLocaleString('en-IN')}.`;
      evidence = ranked.map((r) => ({
        label: r.vendorName,
        value: `Score ${r.scores.finalScore}/100 · ₹${r.unitPrice.toLocaleString('en-IN')}`,
      }));
      metrics = { count: ranked.length, bestScore: bestOption.scores.finalScore, savingsVsHighest };
      suggestedActions = ['Open Quotations Comparison Matrix', 'Approve Recommendation & Create PO'];
      groundedFacts = { ranked: ranked.slice(0, 5), bestOption };
    }
  } else if (/cheapest/.test(ql)) {
    intent = 'cheapest_supplier';
    const allQuotes = await Quotation.find().populate('vendor').sort({ unitPrice: 1 }).lean();
    let pool = allQuotes;
    if (mentionedProduct) {
      const filtered = allQuotes.filter((x) => x.productName.toLowerCase().includes(mentionedProduct));
      if (filtered.length > 0) pool = filtered;
    }
    if (pool.length === 0) {
      deterministicAnswer = `No quotations found matching "${mentionedProduct || 'your criteria'}".`;
    } else {
      const cheapest = pool[0];
      const scored = scoreQuotationCandidates(pool.filter((x) => x.productName === cheapest.productName));
      const best = scored.bestOption;
      deterministicAnswer =
        `Cheapest quotation for "${cheapest.productName}": ${cheapest.vendor?.companyName} at ₹${cheapest.unitPrice.toLocaleString(
          'en-IN'
        )}/unit (${cheapest.deliveryDays} days delivery, Quality rating ${cheapest.vendor?.qualityRating}/100).\n` +
        (best && String(best.vendorId) !== String(cheapest.vendor?._id)
          ? `Note: VendorIQ recommends ${best.vendorName} (₹${best.unitPrice.toLocaleString(
              'en-IN'
            )}/unit, Score ${best.scores.finalScore}/100) as the best overall value due to stronger delivery and quality reliability.`
          : `This supplier is also the top overall VendorIQ choice.`);
      evidence = pool.slice(0, 3).map((p) => ({
        label: p.vendor?.companyName || 'Vendor',
        value: `₹${p.unitPrice.toLocaleString('en-IN')}/unit · ${p.deliveryDays}d`,
      }));
      metrics = { cheapestUnitPrice: cheapest.unitPrice };
      suggestedActions = ['Compare full quotation matrix', 'Negotiate lower rate with top-scored vendor'];
      groundedFacts = { cheapest, best };
    }
  } else if (/which vendor|select|recommend|should i|find\b/i.test(ql)) {
    intent = 'vendor_recommendation';
    const rec = await generateRecommendation({ productKeyword: mentionedProduct, quantity: requestedQty });
    if (!rec.found) {
      deterministicAnswer = 'No matching quotations found in the database to generate a procurement recommendation.';
    } else {
      // Apply recalled user preferences (warranty, budget, brand) onto ranked candidates
      let candidates = [...rec.ranked];
      const appliedConstraintNotes = [];

      if (memoryHints.minWarrantyYears) {
        const minMonths = memoryHints.minWarrantyYears * 12;
        const warrantyEligible = candidates.filter((c) => (c.warrantyMonths ?? 0) >= minMonths);
        if (warrantyEligible.length > 0) {
          candidates = warrantyEligible;
          appliedConstraintNotes.push(
            `Applied recalled minimum ${memoryHints.minWarrantyYears}-year (${minMonths}-month) warranty requirement`
          );
        } else {
          appliedConstraintNotes.push(
            `Note: None of the current quotations meet your recalled ${memoryHints.minWarrantyYears}-year warranty requirement`
          );
        }
      }

      if (memoryHints.activeBudgetInr) {
        const withinBudget = candidates.filter((c) => c.unitPrice <= memoryHints.activeBudgetInr);
        if (withinBudget.length > 0) {
          candidates = withinBudget;
          appliedConstraintNotes.push(
            `Filtered within recalled unit budget of ₹${memoryHints.activeBudgetInr.toLocaleString('en-IN')}`
          );
        } else {
          appliedConstraintNotes.push(
            `Warning: Current quotations exceed your recalled unit budget of ₹${memoryHints.activeBudgetInr.toLocaleString('en-IN')}`
          );
        }
      }

      if (memoryHints.preferredBrands?.length) {
        const brandRegex = new RegExp(memoryHints.preferredBrands.join('|'), 'i');
        const brandMatched = candidates.filter(
          (c) => brandRegex.test(c.specifications || '') || brandRegex.test(c.productName || '')
        );
        if (brandMatched.length > 0) {
          candidates = brandMatched;
          appliedConstraintNotes.push(`Prioritized recalled preferred brand (${memoryHints.preferredBrands.join(', ')})`);
        } else {
          appliedConstraintNotes.push(
            `Recalled brand preference (${memoryHints.preferredBrands.join(', ')}) noted; current catalog quotations list generic specs, so confirm ${memoryHints.preferredBrands.join(', ')} OEM SKU before issuing PO`
          );
        }
      }

      const b = candidates[0] || rec.bestOption;
      const orderTotal = b.totalAmount;
      deterministicAnswer =
        `For ${rec.quantity} units of "${rec.productName}", VendorIQ recommends **${b.vendorName}** (Score: ${b.scores.finalScore}/100).\n` +
        `• Unit Price: ₹${b.unitPrice.toLocaleString('en-IN')} · Estimated Order Total (incl. GST): ₹${orderTotal.toLocaleString('en-IN')}\n` +
        `• Warranty: ${b.warrantyMonths || 12} months · Delivery: ${b.deliveryDays} days · Breakdown: Price ${b.scores.priceScore}, Delivery ${b.scores.deliveryScore}, Quality ${b.scores.qualityScore}, Reliability ${b.scores.reliabilityScore}\n` +
        `• Justification: ${rec.explanation}` +
        (appliedConstraintNotes.length ? `\n• Recalled Memory Context: ${appliedConstraintNotes.join('; ')}.` : '');

      evidence = candidates.map((r) => ({
        label: `${r.vendorName}`,
        value: `Score ${r.scores.finalScore}/100 · ₹${r.unitPrice.toLocaleString('en-IN')}/unit · ${r.warrantyMonths || 12}m warranty`,
      }));
      metrics = { bestScore: b.scores.finalScore, totalOrderValue: orderTotal, savingsVsHighest: rec.savingsVsHighest };
      suggestedActions = ['Approve Recommendation in AI Recommendations', 'Generate Draft Purchase Order'];
      groundedFacts = { ...rec, appliedConstraintNotes, bestOption: b };
    }
  } else if (/risk|danger|warning|critical|high-risk/.test(ql)) {
    intent = 'risk_overview';
    const risks = await analyzeRisks();
    const highRisks = risks.filter((r) => r.riskCategory === 'High' || r.riskCategory === 'Critical');
    if (risks.length === 0) {
      deterministicAnswer = 'No risk assessments have been generated yet. Run a Risk Scan to evaluate vendors.';
    } else {
      deterministicAnswer =
        `Risk Intelligence currently tracks ${risks.length} vendor(s), with ${highRisks.length} flagged as High or Critical risk:\n` +
        (highRisks.length ? highRisks : risks.slice(0, 3))
          .map(
            (r) =>
              `• ${r.vendor?.companyName || 'Vendor'} — ${r.riskCategory.toUpperCase()} (${r.riskScore}/100)${
                r.isPreliminary ? ' [Preliminary]' : ''
              }: ${r.explanation}`
          )
          .join('\n');
      evidence = (highRisks.length ? highRisks : risks.slice(0, 4)).map((r) => ({
        label: r.vendor?.companyName || 'Vendor',
        value: `${r.riskCategory} (${r.riskScore}/100)`,
      }));
      metrics = { totalAssessed: risks.length, highOrCritical: highRisks.length };
      suggestedActions = ['Inspect Risk Intelligence details', 'Source backup vendor for high-risk categories'];
      groundedFacts = { risks: highRisks };
    }
  } else {
    // Best-performing vendor or general search
    intent = 'best_vendor';
    const perf = await analyzePerformance();
    if (perf.all.length === 0) {
      deterministicAnswer = 'No vendors are currently registered in the database.';
    } else {
      const top3 = perf.all.slice(0, 3);
      deterministicAnswer =
        `Top-performing vendors at NexaTech Manufacturing based on composite Quality (35%), Reliability (35%), and Delivery (30%):\n` +
        top3
          .map(
            (v, idx) =>
              `${idx + 1}. ${v.companyName} (${v.category}) — Composite Score ${v.compositeScore}/100 (Quality ${v.qualityRating}, Reliability ${v.reliabilityRating}, Delivery ${v.deliveryRating})`
          )
          .join('\n');
      evidence = top3.map((v) => ({
        label: v.companyName,
        value: `${v.compositeScore}/100 · ${v.category}`,
      }));
      metrics = { totalVendors: perf.all.length, topScore: top3[0].compositeScore };
      suggestedActions = ['View Top Vendor Profile', 'Request updated quotation'];
      groundedFacts = { top3 };
    }
  }

  // Step 3: Optional LLM phrasing polish strictly grounded in deterministicFacts & recalled memory
  let mode = 'deterministic-grounded';
  let finalAnswer = deterministicAnswer;

  const recalledSummaryText = recalledMemories.length
    ? `\n\nRecalled User Preferences/Context (${memoryStatus.primarySource}):\n${recalledMemories
        .map((m) => `- ${m.title}: ${m.summary || m.text}`)
        .join('\n')}`
    : '';

  const llmRes = await generateLlmResponse({
    systemPrompt:
      'You are VendorIQ Intelligence, an enterprise procurement analyst. Rewrite or summarize ONLY the provided verified database facts and recalled user preferences into a crisp, executive answer in INR (₹). NEVER invent numbers, vendors, or statistics not present in the facts.',
    userPrompt: `User Question: ${q}\n\nVerified Backend Answer:\n${deterministicAnswer}${recalledSummaryText}\n\nVerified Evidence:\n${JSON.stringify(
      evidence
    )}`,
  });

  if (llmRes.available && llmRes.content) {
    finalAnswer = llmRes.content;
    mode = `llm-grounded-${llmRes.provider}`;
  }

  // Step 4: Selective Hindsight RETAIN for new durable preferences/decisions
  const retainedMemories = [];
  for (const cand of candidateMemories) {
    const retainOutcome = await retainMemoryWithStatus({
      company,
      scope: 'user',
      memoryKey: cand.memoryKey,
      supersedeKey: cand.supersedeKey,
      memoryType: cand.memoryType,
      vendor: cand.vendor || null,
      vendorName: cand.vendorName || '',
      productName: cand.productName || '',
      title: cand.title,
      summary: cand.summary,
      structuredData: cand.structuredData || {},
      confidence: cand.confidence || 94,
      createdBy: userId,
      context: `VendorIQ Intelligence conversation (${intent})`,
    });

    retainedMemories.push({
      id: retainOutcome.record._id,
      title: cand.title,
      summary: cand.summary,
      hindsightSynced: retainOutcome.hindsightSynced,
      syncStatus: retainOutcome.record.syncStatus,
      warning: retainOutcome.warning || null,
    });
  }

  // Never falsely report Hindsight storage when Hindsight failed
  if (intent === 'memory_retained' && retainedMemories.some((r) => !r.hindsightSynced)) {
    const warnMsg = retainedMemories.find((r) => r.warning)?.warning;
    if (warnMsg) {
      finalAnswer += `\n\nNote: ${warnMsg}`;
    }
  }

  return {
    intent,
    answer: finalAnswer,
    evidence,
    metrics,
    suggestedActions,
    recalledMemories: recalledMemories.slice(0, 5).map((m) => ({
      id: m._id || m.id,
      title: m.title,
      summary: m.summary || m.text,
      source: m.source || memoryStatus.primarySource,
    })),
    retainedMemories,
    memoryStatus,
    mode,
    groundedFactsAvailable: Boolean(groundedFacts),
  };
};

module.exports = {
  searchVendors,
  compareQuotations,
  analyzePerformance,
  analyzeRisks,
  calculateSavings,
  generateRecommendation,
  handleProcurementQuery,
};
