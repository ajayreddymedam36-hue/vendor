const { executeTool } = require('./toolRegistry');
const { createApprovalRequest } = require('../services/approvalService');
const { generateLlmResponse } = require('../services/llmService');

const AGENT_CATALOG = {
  quotation_agent: {
    id: 'quotation_agent',
    name: 'Quotation Analysis Agent',
    shortName: 'Quotation Agent',
    role: 'PDF extraction, quotation normalization, comparison & anomaly detection',
    allowedTools: ['searchVendors', 'analyzeQuotation', 'compareQuotations', 'calculatePotentialSavings'],
  },
  performance_agent: {
    id: 'performance_agent',
    name: 'Vendor Performance Agent',
    shortName: 'Performance Agent',
    role: 'Historical delivery analysis, quality/reliability scoring & weighted ranking',
    allowedTools: ['searchVendors', 'getVendorHistory', 'calculateVendorScore', 'calculatePotentialSavings'],
  },
  risk_agent: {
    id: 'risk_agent',
    name: 'Risk Intelligence Agent',
    shortName: 'Risk Agent',
    role: 'Trend monitoring, price spike/delay/contract/doc risk assessment & alerts',
    allowedTools: ['searchVendors', 'getVendorHistory', 'assessVendorRisk', 'createNotification'],
  },
  negotiation_agent: {
    id: 'negotiation_agent',
    name: 'Negotiation Agent',
    shortName: 'Negotiation Agent',
    role: 'Target price benchmarking, negotiation strategy & guarded email drafting',
    allowedTools: ['getVendorHistory', 'compareQuotations', 'calculatePotentialSavings', 'generateNegotiationMessage'],
  },
  execution_agent: {
    id: 'execution_agent',
    name: 'Procurement Execution Agent',
    shortName: 'Execution Agent',
    role: 'Eligibility verification, duplicate-safe PO drafting & human approval requests',
    allowedTools: ['searchVendors', 'getVendorHistory', 'assessVendorRisk', 'createPurchaseOrderDraft', 'createNotification', 'updatePurchaseOrderStatus'],
  },
};

const runQuotationAgent = async ({ mission, sharedContext }) => {
  const toolCalls = [];
  const missingInformation = [];
  const { productKeyword, quantity } = mission.parsedIntent;

  // Tool 1: compareQuotations
  const cmpCall = await executeTool({
    agentId: 'quotation_agent',
    agentName: AGENT_CATALOG.quotation_agent.name,
    toolName: 'compareQuotations',
    input: { productKeyword, quantity },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(cmpCall);

  const cmpData = cmpCall.output;
  if (!cmpData.found) {
    missingInformation.push(`No quotations found for "${productKeyword || 'requested item'}".`);
    // Fallback vendor search to identify potential suppliers
    const searchCall = await executeTool({
      agentId: 'quotation_agent',
      agentName: AGENT_CATALOG.quotation_agent.name,
      toolName: 'searchVendors',
      input: { queryText: productKeyword },
      missionId: mission._id,
      missionCode: mission.missionCode,
    });
    toolCalls.push(searchCall);
    return {
      output: { found: false, candidateVendors: searchCall.output },
      handoffSummary: `No quotations exist yet for "${productKeyword}". Found ${searchCall.output.length} potential supplier(s) to request quotes from.`,
      toolCalls,
      missingInformation,
    };
  }

  // Tool 2: calculatePotentialSavings
  const savCall = await executeTool({
    agentId: 'quotation_agent',
    agentName: AGENT_CATALOG.quotation_agent.name,
    toolName: 'calculatePotentialSavings',
    input: {
      quotations: cmpData.quotations,
      selectedQuotationId: cmpData.comparison.bestOption?.quotationId,
      quantity: cmpData.quantity,
    },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(savCall);

  if (cmpData.missingInfo?.length) {
    missingInformation.push(...cmpData.missingInfo);
  }

  sharedContext.quotations = cmpData.quotations;
  sharedContext.productName = cmpData.productName;
  sharedContext.quantity = cmpData.quantity;
  sharedContext.quotationComparison = cmpData.comparison;
  sharedContext.priceAnomalies = cmpData.priceAnomalies || [];
  sharedContext.savingsBaseline = savCall.output;

  const cheapest = cmpData.comparison.cheapestOption;
  const fastest = cmpData.comparison.fastestOption;

  return {
    output: {
      productName: cmpData.productName,
      quantity: cmpData.quantity,
      quotationsCount: cmpData.quotations.length,
      cheapestBid: cheapest
        ? { vendorName: cheapest.vendorName, unitPrice: cheapest.unitPrice, deliveryDays: cheapest.deliveryDays }
        : null,
      fastestBid: fastest
        ? { vendorName: fastest.vendorName, deliveryDays: fastest.deliveryDays, unitPrice: fastest.unitPrice }
        : null,
      priceAnomalies: cmpData.priceAnomalies,
      missingInfo: cmpData.missingInfo,
      savingsBaseline: savCall.output,
    },
    handoffSummary: `Analyzed ${cmpData.quotations.length} quotations for ${cmpData.quantity} × ${cmpData.productName}. Lowest bid is ${cheapest?.vendorName} (₹${cheapest?.unitPrice.toLocaleString(
      'en-IN'
    )}/unit, ${cheapest?.deliveryDays}d); fastest is ${fastest?.vendorName} (${fastest?.deliveryDays}d).`,
    toolCalls,
    missingInformation,
  };
};

const runPerformanceAgent = async ({ mission, sharedContext }) => {
  const toolCalls = [];
  const missingInformation = [];
  const { productKeyword, quantity } = mission.parsedIntent;
  const quotations = sharedContext.quotations || [];

  // Tool 1: calculateVendorScore
  const scoreCall = await executeTool({
    agentId: 'performance_agent',
    agentName: AGENT_CATALOG.performance_agent.name,
    toolName: 'calculateVendorScore',
    input: { quotations, productKeyword, quantity },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(scoreCall);

  const scored = scoreCall.output;
  const ranked = scored.ranked || [];

  // Tool 2: getVendorHistory for top 3 ranked vendors
  const histories = [];
  for (const cand of ranked.slice(0, 3)) {
    const histCall = await executeTool({
      agentId: 'performance_agent',
      agentName: AGENT_CATALOG.performance_agent.name,
      toolName: 'getVendorHistory',
      input: { vendorId: cand.vendorId },
      missionId: mission._id,
      missionCode: mission.missionCode,
    });
    toolCalls.push(histCall);
    histories.push({
      vendorId: cand.vendorId,
      vendorName: cand.vendorName,
      recordsCount: histCall.output.recordsCount,
      delayedCount: histCall.output.delayedCount,
      avgQuality: histCall.output.avgQuality,
      trend: histCall.output.trend,
    });
  }

  const decliningVendors = histories.filter((h) => h.trend === 'declining');
  if (ranked.length === 0) {
    missingInformation.push('Insufficient quotation data to compute multi-vendor ranking.');
  }

  sharedContext.performanceRanking = scored;
  sharedContext.vendorHistories = histories;
  sharedContext.selectedCandidate = scored.bestOption || null;

  return {
    output: {
      bestOption: scored.bestOption,
      ranked: ranked.map((r) => ({
        vendorId: r.vendorId,
        vendorName: r.vendorName,
        quotationNumber: r.quotationNumber,
        unitPrice: r.unitPrice,
        totalAmount: r.totalAmount,
        deliveryDays: r.deliveryDays,
        scores: r.scores,
        strengths: r.strengths,
        weaknesses: r.weaknesses,
      })),
      explanation: scored.explanation,
      histories,
      decliningVendors,
    },
    handoffSummary: scored.bestOption
      ? `Ranked ${ranked.length} vendors using 30/25/25/20 formula. Top vendor: ${scored.bestOption.vendorName} (${scored.bestOption.scores.finalScore}/100). ${scored.explanation}`
      : 'Unable to rank vendors due to missing candidate quotations.',
    toolCalls,
    missingInformation,
  };
};

const runRiskAgent = async ({ mission, sharedContext }) => {
  const toolCalls = [];
  const missingInformation = [];
  const ranked = sharedContext.performanceRanking?.ranked || [];
  let targetVendors = ranked.map((r) => ({ vendorId: r.vendorId, vendorName: r.vendorName }));

  if (targetVendors.length === 0) {
    const searchCall = await executeTool({
      agentId: 'risk_agent',
      agentName: AGENT_CATALOG.risk_agent.name,
      toolName: 'searchVendors',
      input: { queryText: mission.parsedIntent.vendorKeyword || mission.parsedIntent.productKeyword },
      missionId: mission._id,
      missionCode: mission.missionCode,
    });
    toolCalls.push(searchCall);
    targetVendors = searchCall.output.slice(0, 4).map((v) => ({ vendorId: v._id, vendorName: v.companyName }));
  }

  const assessments = [];
  for (const tv of targetVendors) {
    const riskCall = await executeTool({
      agentId: 'risk_agent',
      agentName: AGENT_CATALOG.risk_agent.name,
      toolName: 'assessVendorRisk',
      input: { vendorId: tv.vendorId, persist: true },
      missionId: mission._id,
      missionCode: mission.missionCode,
    });
    toolCalls.push(riskCall);
    assessments.push(riskCall.output);

    if (riskCall.output.riskCategory === 'High' || riskCall.output.riskCategory === 'Critical') {
      const notifCall = await executeTool({
        agentId: 'risk_agent',
        agentName: AGENT_CATALOG.risk_agent.name,
        toolName: 'createNotification',
        input: {
          category: 'High Risk',
          vendorId: tv.vendorId,
          vendorName: riskCall.output.vendorName,
          title: `Mission Risk Flag (${riskCall.output.riskCategory}): ${riskCall.output.vendorName}`,
          description: riskCall.output.explanation,
          severity: riskCall.output.riskCategory === 'Critical' ? 'critical' : 'high',
          recommendedAction: riskCall.output.recommendedAction,
        },
        missionId: mission._id,
        missionCode: mission.missionCode,
      });
      toolCalls.push(notifCall);
    }
  }

  // If top candidate has High/Critical risk, look for safer ranked backup
  const topCandidate = sharedContext.selectedCandidate;
  if (topCandidate) {
    const topRisk = assessments.find((a) => String(a.vendor) === String(topCandidate.vendorId));
    if (topRisk && (topRisk.riskCategory === 'High' || topRisk.riskCategory === 'Critical')) {
      const safer = ranked.find((r) => {
        const ra = assessments.find((a) => String(a.vendor) === String(r.vendorId));
        return ra && (ra.riskCategory === 'Low' || ra.riskCategory === 'Medium');
      });
      if (safer) {
        sharedContext.riskOverrideNote = `Top scored vendor ${topCandidate.vendorName} had ${topRisk.riskCategory} risk; switched recommendation to safer qualified vendor ${safer.vendorName}.`;
        sharedContext.selectedCandidate = safer;
      }
    }
  }

  sharedContext.riskAssessments = assessments;
  const elevated = assessments.filter((a) => a.riskCategory === 'High' || a.riskCategory === 'Critical');

  return {
    output: {
      assessedCount: assessments.length,
      elevatedRiskCount: elevated.length,
      assessments,
      selectedVendorRisk: sharedContext.selectedCandidate
        ? assessments.find((a) => String(a.vendor) === String(sharedContext.selectedCandidate.vendorId)) || null
        : null,
    },
    handoffSummary: `Assessed ${assessments.length} vendor(s): ${elevated.length} High/Critical risk detected. ${
      sharedContext.selectedCandidate
        ? `Recommended supplier ${sharedContext.selectedCandidate.vendorName} risk status: ${
            assessments.find((a) => String(a.vendor) === String(sharedContext.selectedCandidate.vendorId))?.riskCategory || 'Low'
          }.`
        : ''
    }`,
    toolCalls,
    missingInformation,
  };
};

const runNegotiationAgent = async ({ mission, sharedContext, userId }) => {
  const toolCalls = [];
  const missingInformation = [];
  const candidate = sharedContext.selectedCandidate;

  if (!candidate) {
    missingInformation.push('No selected supplier available for negotiation.');
    return {
      output: { skipped: true, reason: 'No selected supplier available.' },
      handoffSummary: 'Negotiation skipped: no recommended candidate supplier identified.',
      toolCalls,
      missingInformation,
    };
  }

  // Benchmark target price against cheapest alternative or 5-6% realistic volume discount for >=50 units
  const cheapest = sharedContext.quotationComparison?.cheapestOption;
  const currentPrice = candidate.unitPrice;
  const qty = sharedContext.quantity || candidate.quantity || 1;
  let targetPrice = Math.round(currentPrice * (qty >= 100 ? 0.94 : 0.96));
  if (cheapest && cheapest.unitPrice < currentPrice) {
    // Realistic midpoint slightly above low-reliability cheapest bid
    targetPrice = Math.round((currentPrice + Math.max(cheapest.unitPrice, currentPrice * 0.91)) / 2);
  }

  // Tool 1: getVendorHistory
  const histCall = await executeTool({
    agentId: 'negotiation_agent',
    agentName: AGENT_CATALOG.negotiation_agent.name,
    toolName: 'getVendorHistory',
    input: { vendorId: candidate.vendorId },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(histCall);

  // Tool 2: calculatePotentialSavings
  const savCall = await executeTool({
    agentId: 'negotiation_agent',
    agentName: AGENT_CATALOG.negotiation_agent.name,
    toolName: 'calculatePotentialSavings',
    input: {
      quotations: sharedContext.quotations || [],
      selectedQuotationId: candidate.quotationId,
      targetPrice,
      quantity: qty,
    },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(savCall);

  // Tool 3: generateNegotiationMessage (saves Draft in NegotiationHistory; NEVER auto-sends!)
  const negCall = await executeTool({
    agentId: 'negotiation_agent',
    agentName: AGENT_CATALOG.negotiation_agent.name,
    toolName: 'generateNegotiationMessage',
    input: {
      vendorId: candidate.vendorId,
      quotationId: candidate.quotationId,
      currentPrice,
      targetPrice,
      tone: qty >= 50 ? 'Long-Term Partnership' : 'Collaborative',
      userId,
    },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(negCall);

  const strategy = {
    vendorName: candidate.vendorName,
    currentUnitPrice: currentPrice,
    suggestedTargetPrice: targetPrice,
    discountPercent: Number((((currentPrice - targetPrice) / (currentPrice || 1)) * 100).toFixed(1)),
    projectedNegotiationSavings: savCall.output.negotiationSavings,
    leveragePoints: [
      `Order volume commitment: ${qty} units`,
      cheapest && cheapest.unitPrice < currentPrice
        ? `Competitive bid benchmark at ₹${cheapest.unitPrice.toLocaleString('en-IN')}/unit`
        : 'Long-term NexaTech Manufacturing preferred partner status',
      `Historical track record: ${histCall.output.recordsCount} prior deliveries`,
    ],
    draftEmail: negCall.output.draft.generatedMessage,
    savedNegotiationId: negCall.output.savedNegotiationId,
  };

  // Create Approval Request for sending external vendor email
  const emailApproval = await createApprovalRequest({
    missionId: mission._id,
    actionType: 'Send Vendor Email',
    agentResponsible: AGENT_CATALOG.negotiation_agent.name,
    title: `Send Price Negotiation Email to ${candidate.vendorName}`,
    description: `Request ${strategy.discountPercent}% discount (₹${currentPrice.toLocaleString(
      'en-IN'
    )} → ₹${targetPrice.toLocaleString('en-IN')}/unit) for ${qty} × ${candidate.productName}.`,
    supportingEvidence: {
      currentPrice,
      targetPrice,
      projectedSavings: savCall.output.negotiationSavings,
      leveragePoints: strategy.leveragePoints,
      emailPreview: strategy.draftEmail,
    },
    estimatedFinancialImpact: savCall.output.negotiationSavings,
    targetModel: 'NegotiationHistory',
    targetId: negCall.output.savedNegotiationId,
    requestedBy: userId,
    company: mission.company,
  });

  sharedContext.negotiationStrategy = strategy;
  sharedContext.approvalsCreated = [...(sharedContext.approvalsCreated || []), emailApproval._id];

  return {
    output: {
      strategy,
      approvalRequestId: emailApproval._id,
      approvalRequestCode: emailApproval.requestCode,
    },
    handoffSummary: `Prepared negotiation strategy for ${candidate.vendorName}: target ₹${targetPrice.toLocaleString(
      'en-IN'
    )}/unit (-${strategy.discountPercent}%, potential additional savings ₹${savCall.output.negotiationSavings.toLocaleString(
      'en-IN'
    )}). Email draft saved and queued for human approval (${emailApproval.requestCode}).`,
    toolCalls,
    missingInformation,
    approvalsCreated: [emailApproval._id],
  };
};

const runExecutionAgent = async ({ mission, sharedContext, userId }) => {
  const toolCalls = [];
  const missingInformation = [];
  const candidate = sharedContext.selectedCandidate;

  if (!candidate) {
    missingInformation.push('Cannot draft Purchase Order without a recommended vendor.');
    return {
      output: { skipped: true, reason: 'No recommended vendor selected.' },
      handoffSummary: 'Purchase Order preparation skipped: no eligible supplier selected.',
      toolCalls,
      missingInformation,
    };
  }

  // Tool 1: Re-verify eligibility & risk before drafting PO
  const riskCheck = await executeTool({
    agentId: 'execution_agent',
    agentName: AGENT_CATALOG.execution_agent.name,
    toolName: 'assessVendorRisk',
    input: { vendorId: candidate.vendorId, persist: false },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(riskCheck);

  const qty = sharedContext.quantity || candidate.quantity || 1;
  // Tool 2: createPurchaseOrderDraft (with duplicate prevention)
  const poCall = await executeTool({
    agentId: 'execution_agent',
    agentName: AGENT_CATALOG.execution_agent.name,
    toolName: 'createPurchaseOrderDraft',
    input: {
      vendorId: candidate.vendorId,
      quotationId: candidate.quotationId,
      productName: candidate.productName,
      category: candidate.category,
      quantity: qty,
      unitPrice: candidate.unitPrice,
      taxPercent: candidate.taxPercent ?? 18,
      deliveryDays: candidate.deliveryDays,
      paymentTerms: candidate.paymentTerms,
      notes: `Generated via Procurement Mission ${mission.missionCode}. Score: ${candidate.scores.finalScore}/100. Risk: ${riskCheck.output.riskCategory}.`,
      missionId: mission.missionCode,
      userId,
    },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(poCall);

  const po = poCall.output.purchaseOrder;

  // Create Human Approval Request for PO / Financial Expenditure
  const poApproval = await createApprovalRequest({
    missionId: mission._id,
    actionType: 'Purchase Order Approval',
    agentResponsible: AGENT_CATALOG.execution_agent.name,
    title: `Approve PO ${po.poNumber} — ${candidate.vendorName} (${qty} × ${candidate.productName})`,
    description: `Commit ₹${Number(po.totalValue).toLocaleString('en-IN')} (incl. GST) to ${
      candidate.vendorName
    }. VendorIQ Score: ${candidate.scores.finalScore}/100. Risk Level: ${riskCheck.output.riskCategory}.`,
    supportingEvidence: {
      poNumber: po.poNumber,
      vendorName: candidate.vendorName,
      vendorScore: candidate.scores.finalScore,
      riskCategory: riskCheck.output.riskCategory,
      riskScore: riskCheck.output.riskScore,
      unitPrice: candidate.unitPrice,
      quantity: qty,
      totalValue: po.totalValue,
      expectedDeliveryDate: po.expectedDeliveryDate,
    },
    estimatedFinancialImpact: po.totalValue,
    targetModel: 'PurchaseOrder',
    targetId: po._id,
    requestedBy: userId,
    company: mission.company,
  });

  // Notify procurement manager
  const notifCall = await executeTool({
    agentId: 'execution_agent',
    agentName: AGENT_CATALOG.execution_agent.name,
    toolName: 'createNotification',
    input: {
      category: 'Pending Quotation',
      vendorId: candidate.vendorId,
      vendorName: candidate.vendorName,
      title: `Approval Required: PO ${po.poNumber} (Mission ${mission.missionCode})`,
      description: `${AGENT_CATALOG.execution_agent.name} prepared PO ${po.poNumber} for ₹${Number(
        po.totalValue
      ).toLocaleString('en-IN')}. Review in Approval Center.`,
      severity: 'medium',
      recommendedAction: `Approve or reject ${poApproval.requestCode} in Approval Center.`,
    },
    missionId: mission._id,
    missionCode: mission.missionCode,
  });
  toolCalls.push(notifCall);

  sharedContext.draftPurchaseOrder = po;
  sharedContext.approvalsCreated = [...(sharedContext.approvalsCreated || []), poApproval._id];

  return {
    output: {
      purchaseOrder: po,
      deduplicated: poCall.output.deduplicated,
      approvalRequestId: poApproval._id,
      approvalRequestCode: poApproval.requestCode,
      riskStatusVerified: riskCheck.output.riskCategory,
    },
    handoffSummary: `Prepared PO draft ${po.poNumber} (₹${Number(po.totalValue).toLocaleString(
      'en-IN'
    )}, Status: Pending Approval) and submitted authorization request ${poApproval.requestCode}.`,
    toolCalls,
    missingInformation,
    approvalsCreated: [poApproval._id],
    draftPurchaseOrderId: po._id,
  };
};

const AGENT_RUNNERS = {
  quotation_agent: runQuotationAgent,
  performance_agent: runPerformanceAgent,
  risk_agent: runRiskAgent,
  negotiation_agent: runNegotiationAgent,
  execution_agent: runExecutionAgent,
};

module.exports = {
  AGENT_CATALOG,
  AGENT_RUNNERS,
};
