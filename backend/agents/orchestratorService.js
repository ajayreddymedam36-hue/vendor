const ProcurementMission = require('../models/ProcurementMission');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { AGENT_CATALOG, AGENT_RUNNERS } = require('./specializedAgents');
const {
  recallMemoriesWithContext,
  retainMemoryWithStatus,
} = require('../services/agentMemoryService');
const { generateLlmResponse } = require('../services/llmService');

const parseMissionIntent = (objective = '') => {
  const text = objective.trim();
  const lower = text.toLowerCase();

  // Extract quantity
  const qtyMatch = lower.match(/\b(\d{1,5})\s*(?:units?|pcs|pieces|laptops?|boxes?|cartons?|boards?|controllers?|kits?|monitors?|chairs?)?/i);
  const quantity = qtyMatch && Number(qtyMatch[1]) > 0 && Number(qtyMatch[1]) < 100000 ? Number(qtyMatch[1]) : null;

  // Extract product keyword
  const productMap = [
    ['laptop', 'laptop'],
    ['pcb', 'pcb'],
    ['controller', 'controller'],
    ['fastener', 'fastener'],
    ['steel', 'steel'],
    ['carton', 'carton'],
    ['box', 'carton'],
    ['monitor', 'monitor'],
    ['chair', 'chair'],
    ['freight', 'freight'],
    ['gateway', 'gateway'],
  ];
  let productKeyword = '';
  for (const [needle, canonical] of productMap) {
    if (lower.includes(needle)) {
      productKeyword = canonical;
      break;
    }
  }

  // Extract vendor keyword if mentioned
  const vendorHints = ['apex', 'budgettech', 'vertex', 'kaveri', 'bharat', 'abc supplies', 'greenpack', 'deccan', 'swiftline', 'metro'];
  const vendorKeyword = vendorHints.find((vh) => lower.includes(vh)) || '';

  // Determine dynamically which capabilities are needed
  const wantsQuotation = /quot|compare|price|bid|cheapest|best supplier|best vendor|purchase|buy|procure|order|select/.test(lower);
  const wantsPerformance = /perform|reliab|qualit|rank|best|score|history|deliver|supplier|vendor|purchase|buy|procure/.test(lower);
  const wantsRisk = /risk|delay|spike|contract|reliab|audit|safe|warning|purchase|buy|procure/.test(lower);
  const wantsNegotiation = /negotiat|discount|lower price|better price|target price|email|renegotiate/.test(lower);
  const wantsExecution = /purchase order|\bpo\b|prepare.*order|generate.*order|draft.*order|create.*order|buy|procure|purchase\s+\d+/.test(lower);

  const requestedCapabilities = [];
  if (wantsQuotation) requestedCapabilities.push('quotation_analysis');
  if (wantsPerformance) requestedCapabilities.push('performance_scoring');
  if (wantsRisk) requestedCapabilities.push('risk_assessment');
  if (wantsNegotiation) requestedCapabilities.push('negotiation');
  if (wantsExecution) requestedCapabilities.push('purchase_execution');

  if (requestedCapabilities.length === 0) {
    requestedCapabilities.push('quotation_analysis', 'performance_scoring');
  }

  return {
    productKeyword,
    quantity,
    vendorKeyword,
    requestedCapabilities,
    planningMode: 'deterministic-dynamic',
  };
};

const buildDynamicPlan = async ({ objective, parsedIntent, memories }) => {
  const steps = [];
  const caps = new Set(parsedIntent.requestedCapabilities);
  const itemLabel = `${parsedIntent.quantity ? `${parsedIntent.quantity} × ` : ''}${
    parsedIntent.productKeyword || 'requested procurement items'
  }`;

  if (caps.has('quotation_analysis')) {
    steps.push({
      stepNumber: steps.length + 1,
      agentId: 'quotation_agent',
      agentName: AGENT_CATALOG.quotation_agent.name,
      taskTitle: `Compare & validate quotations for ${itemLabel}`,
      rationale: 'Normalize pricing, taxes, delivery timelines, and detect missing fields or price anomalies.',
      dependsOn: [],
      status: 'Idle',
    });
  }

  if (caps.has('performance_scoring')) {
    steps.push({
      stepNumber: steps.length + 1,
      agentId: 'performance_agent',
      agentName: AGENT_CATALOG.performance_agent.name,
      taskTitle: 'Analyze historical reliability & calculate weighted vendor rankings',
      rationale: 'Apply 30/25/25/20 deterministic scoring combined with historical delivery performance records.',
      dependsOn: caps.has('quotation_analysis') ? ['quotation_agent'] : [],
      status: 'Idle',
    });
  }

  if (caps.has('risk_assessment')) {
    steps.push({
      stepNumber: steps.length + 1,
      agentId: 'risk_agent',
      agentName: AGENT_CATALOG.risk_agent.name,
      taskTitle: 'Assess supplier risk indicators, delays & contract compliance',
      rationale: 'Verify shortlisted vendors against historical delays, complaints, price spikes, and expiring contracts.',
      dependsOn: caps.has('performance_scoring') ? ['performance_agent'] : [],
      status: 'Idle',
    });
  }

  if (caps.has('negotiation')) {
    steps.push({
      stepNumber: steps.length + 1,
      agentId: 'negotiation_agent',
      agentName: AGENT_CATALOG.negotiation_agent.name,
      taskTitle: 'Formulate target price strategy & draft vendor negotiation email',
      rationale: 'Benchmark competitive bids and order volume to draft an approval-gated negotiation message.',
      dependsOn: ['performance_agent', 'risk_agent'].filter((d) => steps.some((s) => s.agentId === d)),
      status: 'Idle',
    });
  }

  if (caps.has('purchase_execution')) {
    steps.push({
      stepNumber: steps.length + 1,
      agentId: 'execution_agent',
      agentName: AGENT_CATALOG.execution_agent.name,
      taskTitle: 'Verify eligibility, draft Purchase Order & create Approval Request',
      rationale: 'Create duplicate-safe PO draft in Pending Approval and route financial commitment for human sign-off.',
      dependsOn: ['performance_agent', 'risk_agent'].filter((d) => steps.some((s) => s.agentId === d)),
      status: 'Idle',
    });
  }

  // Optional LLM refinement of orchestrator plan summary (strictly keeping deterministic steps)
  let summary = `Master Orchestrator selected ${steps.length} specialized agent(s) dynamically for "${objective}"${
    memories.length ? ` (incorporating ${memories.length} historical business memory record(s))` : ''
  }.`;

  const llmPlan = await generateLlmResponse({
    systemPrompt:
      'You are the VendorIQ Master Orchestrator. Summarize the execution plan concisely in 2 sentences based ONLY on the given objective and selected agents.',
    userPrompt: `Objective: ${objective}\nSelected Agents: ${steps.map((s) => s.agentName).join(' -> ')}`,
  });
  if (llmPlan.available && llmPlan.content) {
    summary = llmPlan.content;
  }

  return { steps, summary };
};

const runMissionExecution = async (missionId, userId = null, startFromStepIndex = 0) => {
  const mission = await ProcurementMission.findById(missionId);
  if (!mission) throw new Error('Mission not found');

  mission.status = 'Running';
  await mission.save();

  const sharedContext = { ...(mission.sharedContext || {}) };
  const missingInformation = new Set(mission.missingInformation || []);
  const consistencyChecks = [...(mission.consistencyChecks || [])];
  let approvalsCreated = [...(mission.approvalRequests || [])];
  let draftPoId = mission.draftPurchaseOrder || null;

  for (let i = startFromStepIndex; i < mission.plan.length; i += 1) {
    const step = mission.plan[i];
    if (step.status === 'Completed') continue;

    const runner = AGENT_RUNNERS[step.agentId];
    if (!runner) {
      step.status = 'Failed';
      step.errors.push(`Unknown agent "${step.agentId}"`);
      await mission.save();
      continue;
    }

    step.status = 'Running';
    step.startedAt = new Date();
    await mission.save();

    await AgentExecutionLog.create({
      mission: mission._id,
      missionCode: mission.missionCode,
      agentId: step.agentId,
      agentName: step.agentName,
      eventType: 'AGENT_STARTED',
      status: 'Running',
      message: `${step.agentName} started task: ${step.taskTitle}`,
      attempt: step.attempts + 1,
    });

    let succeeded = false;
    while (step.attempts <= step.maxRetries && !succeeded) {
      step.attempts += 1;
      try {
        const result = await runner({ mission, step, sharedContext, userId });
        step.toolCalls = result.toolCalls || [];
        step.toolsUsed = [...new Set(step.toolCalls.map((t) => t.toolName))];
        step.output = result.output;
        step.handoffSummary = result.handoffSummary;
        step.status = 'Completed';
        step.completedAt = new Date();

        (result.missingInformation || []).forEach((m) => missingInformation.add(m));
        if (result.approvalsCreated?.length) {
          approvalsCreated = [...new Set([...approvalsCreated.map(String), ...result.approvalsCreated.map(String)])];
        }
        if (result.draftPurchaseOrderId) {
          draftPoId = result.draftPurchaseOrderId;
        }

        await AgentExecutionLog.create({
          mission: mission._id,
          missionCode: mission.missionCode,
          agentId: step.agentId,
          agentName: step.agentName,
          eventType: 'AGENT_COMPLETED',
          status: 'Completed',
          message: `${step.agentName} completed: ${result.handoffSummary}`,
          attempt: step.attempts,
        });

        await AgentExecutionLog.create({
          mission: mission._id,
          missionCode: mission.missionCode,
          agentId: 'master_orchestrator',
          agentName: 'Master Orchestrator',
          eventType: 'HANDOFF',
          status: 'Running',
          message: `Handoff from ${step.agentName} stored in shared mission context.`,
        });

        succeeded = true;
      } catch (err) {
        step.errors.push(`Attempt ${step.attempts}: ${err.message}`);
        if (step.attempts <= step.maxRetries) {
          await AgentExecutionLog.create({
            mission: mission._id,
            missionCode: mission.missionCode,
            agentId: step.agentId,
            agentName: step.agentName,
            eventType: 'RETRY',
            status: 'Running',
            message: `${step.agentName} encountered error (${err.message}); retrying (${step.attempts}/${step.maxRetries})...`,
            attempt: step.attempts,
          });
        } else {
          step.status = 'Failed';
          step.completedAt = new Date();
          await AgentExecutionLog.create({
            mission: mission._id,
            missionCode: mission.missionCode,
            agentId: step.agentId,
            agentName: step.agentName,
            eventType: 'AGENT_FAILED',
            status: 'Failed',
            message: `${step.agentName} failed after ${step.attempts} attempt(s): ${err.message}`,
            attempt: step.attempts,
          });
        }
      }
    }

    mission.sharedContext = sharedContext;
    mission.markModified('sharedContext');
    mission.missingInformation = Array.from(missingInformation);
    mission.approvalRequests = approvalsCreated;
    mission.draftPurchaseOrder = draftPoId;
    await mission.save();
  }

  // Consistency & completeness checks by Master Orchestrator
  const selected = sharedContext.selectedCandidate;
  if (sharedContext.riskOverrideNote) {
    consistencyChecks.push(sharedContext.riskOverrideNote);
  }
  if (selected && sharedContext.quotationComparison?.cheapestOption) {
    const cheap = sharedContext.quotationComparison.cheapestOption;
    if (String(cheap.vendorId) !== String(selected.vendorId)) {
      consistencyChecks.push(
        `Consistency check passed: avoided lowest-price trap (${cheap.vendorName} at ₹${cheap.unitPrice.toLocaleString(
          'en-IN'
        )}) in favor of higher-reliability ${selected.vendorName} (${selected.scores.finalScore}/100).`
      );
    }
  }
  if (approvalsCreated.length > 0) {
    consistencyChecks.push(
      `Authorization gate active: ${approvalsCreated.length} action(s) await explicit human approval before financial commitment or external dispatch.`
    );
  }

  const anyFailed = mission.plan.some((s) => s.status === 'Failed');
  const finalStatus = anyFailed
    ? 'Failed'
    : approvalsCreated.length > 0
      ? 'Awaiting Approval'
      : 'Completed';

  const finalReport = {
    missionCode: mission.missionCode,
    objective: mission.objective,
    recommendedVendor: selected
      ? {
          vendorId: selected.vendorId,
          vendorName: selected.vendorName,
          finalScore: selected.scores.finalScore,
          unitPrice: selected.unitPrice,
          quantity: sharedContext.quantity || selected.quantity,
          totalAmount: selected.totalAmount,
          deliveryDays: selected.deliveryDays,
          explanation: sharedContext.performanceRanking?.explanation || '',
        }
      : null,
    savingsAnalysis: sharedContext.savingsBaseline || null,
    riskSummary: sharedContext.riskAssessments
      ? {
          totalAssessed: sharedContext.riskAssessments.length,
          elevatedRiskVendors: sharedContext.riskAssessments
            .filter((a) => a.riskCategory === 'High' || a.riskCategory === 'Critical')
            .map((a) => `${a.vendorName} (${a.riskCategory} ${a.riskScore}/100)`),
        }
      : null,
    negotiationStrategy: sharedContext.negotiationStrategy || null,
    draftPurchaseOrder: sharedContext.draftPurchaseOrder
      ? {
          id: sharedContext.draftPurchaseOrder._id,
          poNumber: sharedContext.draftPurchaseOrder.poNumber,
          totalValue: sharedContext.draftPurchaseOrder.totalValue,
          status: sharedContext.draftPurchaseOrder.status,
        }
      : null,
    approvalsPendingCount: approvalsCreated.length,
    missingInformation: Array.from(missingInformation),
    consistencyChecks,
    generatedAt: new Date(),
  };

  mission.status = finalStatus;
  mission.consistencyChecks = consistencyChecks;
  mission.finalReport = finalReport;
  mission.completedAt = new Date();
  await mission.save();

  await AgentExecutionLog.create({
    mission: mission._id,
    missionCode: mission.missionCode,
    agentId: 'master_orchestrator',
    agentName: 'Master Orchestrator',
    eventType: finalStatus === 'Awaiting Approval' ? 'APPROVAL_REQUIRED' : 'MISSION_COMPLETED',
    status: finalStatus,
    message: `Mission ${mission.missionCode} reached status "${finalStatus}". ${
      selected ? `Recommended ${selected.vendorName} (${selected.scores.finalScore}/100).` : ''
    }`,
  });

  // Retain selective procurement decision into Hindsight (+ MongoDB metadata/fallback)
  if (selected) {
    const retainOutcome = await retainMemoryWithStatus({
      company: mission.company,
      scope: userId ? 'user' : 'organization',
      memoryKey: `mission_${mission.missionCode}`,
      memoryType: 'procurement_decision',
      vendor: selected.vendorId,
      vendorName: selected.vendorName,
      category: selected.category,
      productName: selected.productName,
      title: `Mission ${mission.missionCode}: Recommended ${selected.vendorName}`,
      summary: `For "${mission.objective}", Master Orchestrator selected ${selected.vendorName} (Score ${
        selected.scores.finalScore
      }/100, ₹${selected.unitPrice.toLocaleString('en-IN')}/unit).`,
      structuredData: {
        score: selected.scores.finalScore,
        unitPrice: selected.unitPrice,
        quantity: sharedContext.quantity || selected.quantity,
      },
      confidence: 88,
      sourceMission: mission._id,
      createdBy: userId,
      context: `Procurement Mission ${mission.missionCode}`,
    });

    await AgentExecutionLog.create({
      mission: mission._id,
      missionCode: mission.missionCode,
      agentId: 'master_orchestrator',
      agentName: 'Master Orchestrator',
      eventType: retainOutcome.hindsightSynced ? 'MEMORY_RETAINED' : 'MEMORY_FALLBACK',
      status: finalStatus,
      message: retainOutcome.hindsightSynced
        ? `Retained decision for ${selected.vendorName} into Hindsight bank (${retainOutcome.hindsightResult.bankId}).`
        : `Stored decision for ${selected.vendorName} in MongoDB fallback (${retainOutcome.warning || 'Hindsight unconfigured'}).`,
    });
  }

  return ProcurementMission.findById(mission._id)
    .populate('approvalRequests')
    .populate('draftPurchaseOrder')
    .lean();
};

const createAndLaunchMission = async ({ objective, user, awaitCompletion = false }) => {
  const company = user?.company || 'NexaTech Manufacturing';
  const parsedIntent = parseMissionIntent(objective);
  const recallBundle = await recallMemoriesWithContext({
    company,
    userId: user?._id || null,
    query: objective,
    productKeyword: parsedIntent.productKeyword,
  });
  const memories = recallBundle.memories || [];

  const { steps, summary } = await buildDynamicPlan({ objective, parsedIntent, memories });
  const missionCode = `MSN-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

  const mission = await ProcurementMission.create({
    missionCode,
    objective: objective.trim(),
    company,
    parsedIntent,
    status: 'Planning',
    orchestratorSummary: summary,
    plan: steps,
    sharedContext: {
      recalledMemoryHints: recallBundle.hints,
      memoryRetrievalStatus: recallBundle.retrievalStatus,
    },
    memoryUsed: memories.map((m) => ({
      id: m._id || m.id,
      memoryType: m.memoryType,
      title: m.title,
      summary: m.summary || m.text,
      vendorName: m.vendorName,
      source: m.source || recallBundle.retrievalStatus.primarySource,
    })),
    memoryStatus: recallBundle.retrievalStatus,
    createdBy: user?._id || null,
    startedAt: new Date(),
  });

  await AgentExecutionLog.create({
    mission: mission._id,
    missionCode: mission.missionCode,
    agentId: 'master_orchestrator',
    agentName: 'Master Orchestrator',
    eventType: recallBundle.retrievalStatus.hindsightAvailable ? 'MEMORY_RECALLED' : 'MEMORY_FALLBACK',
    status: 'Planning',
    message: recallBundle.retrievalStatus.hindsightAvailable
      ? `Hindsight recall retrieved ${memories.length} relevant memory item(s) from isolated bank.`
      : recallBundle.retrievalStatus.warning || `Recalled ${memories.length} record(s) from MongoDB fallback.`,
  });

  await AgentExecutionLog.create({
    mission: mission._id,
    missionCode: mission.missionCode,
    agentId: 'master_orchestrator',
    agentName: 'Master Orchestrator',
    eventType: 'PLAN_CREATED',
    status: 'Planning',
    message: `${summary} Plan: ${steps.map((s) => s.agentName).join(' → ')}`,
  });

  if (awaitCompletion) {
    return runMissionExecution(mission._id, user?._id || null, 0);
  }

  // Launch step-by-step asynchronous execution so UI watches live agent transitions
  setImmediate(() => {
    runMissionExecution(mission._id, user?._id || null, 0).catch((err) => {
      console.error(`[VendorIQ Mission ${missionCode}] Execution error:`, err);
    });
  });

  return ProcurementMission.findById(mission._id).lean();
};

const retryMissionStep = async ({ missionId, stepNumber, user }) => {
  const mission = await ProcurementMission.findById(missionId);
  if (!mission) throw new Error('Mission not found');
  const idx = mission.plan.findIndex((s) => s.stepNumber === Number(stepNumber));
  if (idx === -1) throw new Error('Mission step not found');

  mission.plan[idx].status = 'Idle';
  mission.plan[idx].attempts = 0;
  await mission.save();

  return runMissionExecution(mission._id, user?._id || null, idx);
};

module.exports = {
  createAndLaunchMission,
  runMissionExecution,
  retryMissionStep,
  parseMissionIntent,
};
