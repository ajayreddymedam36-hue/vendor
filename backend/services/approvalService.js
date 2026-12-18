const ApprovalRequest = require('../models/ApprovalRequest');
const PurchaseOrder = require('../models/PurchaseOrder');
const NegotiationHistory = require('../models/NegotiationHistory');
const Vendor = require('../models/Vendor');
const Notification = require('../models/Notification');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { storeBusinessMemory } = require('./agentMemoryService');

const createApprovalRequest = async ({
  missionId = null,
  actionType,
  agentResponsible,
  title,
  description,
  supportingEvidence = {},
  estimatedFinancialImpact = 0,
  targetModel = 'None',
  targetId = null,
  executionPayload = {},
  requestedBy = null,
  company = 'NexaTech Manufacturing',
}) => {
  // Prevent duplicate pending approval for same target & actionType
  if (targetId) {
    const existing = await ApprovalRequest.findOne({
      targetId,
      actionType,
      status: 'Pending',
    }).lean();
    if (existing) return existing;
  }

  const requestCode = `APR-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
  return ApprovalRequest.create({
    requestCode,
    mission: missionId,
    actionType,
    agentResponsible,
    title,
    description,
    supportingEvidence,
    estimatedFinancialImpact,
    targetModel,
    targetId,
    executionPayload,
    status: 'Pending',
    requestedBy,
    company,
  });
};

const decideApprovalRequest = async ({ requestId, decision, notes = '', user }) => {
  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new Error('Decision must be Approved or Rejected.');
  }

  const reqDoc = await ApprovalRequest.findById(requestId);
  if (!reqDoc) {
    throw new Error('Approval request not found.');
  }
  if (reqDoc.status !== 'Pending') {
    throw new Error(`Approval request ${reqDoc.requestCode} is already ${reqDoc.status}.`);
  }

  reqDoc.status = decision;
  reqDoc.decisionNotes = notes;
  reqDoc.decidedBy = user._id;
  reqDoc.decidedAt = new Date();
  await reqDoc.save();

  let executionOutcome = 'Recorded human decision.';

  // Execute the guarded action ONLY after explicit human approval
  if (decision === 'Approved') {
    if (
      (reqDoc.actionType === 'Purchase Order Approval' ||
        reqDoc.actionType === 'Procurement Expenditure') &&
      reqDoc.targetModel === 'PurchaseOrder' &&
      reqDoc.targetId
    ) {
      const po = await PurchaseOrder.findByIdAndUpdate(
        reqDoc.targetId,
        {
          status: 'Approved',
          approvedBy: user._id,
          approvalNotes: notes || `Approved via Approval Center (${reqDoc.requestCode})`,
        },
        { new: true }
      ).populate('vendor');

      if (po) {
        executionOutcome = `Purchase Order ${po.poNumber} approved for ₹${Number(po.totalValue).toLocaleString('en-IN')}.`;
        await Notification.create({
          category: 'New PO',
          recipientRole: 'vendor',
          vendor: po.vendor?._id,
          vendorName: po.vendor?.companyName || '',
          title: `New Purchase Order Dispatched: ${po.poNumber}`,
          description: `NexaTech Manufacturing issued ${po.poNumber} for ₹${Number(po.totalValue).toLocaleString('en-IN')}.`,
          severity: 'medium',
          recommendedAction: 'Review and accept the order in your Vendor Portal.',
          alertDate: new Date(),
        });
        await storeBusinessMemory({
          company: reqDoc.company,
          scope: 'user',
          memoryKey: `approval_po_${po.poNumber}`,
          memoryType: 'approved_recommendation',
          vendor: po.vendor?._id,
          vendorName: po.vendor?.companyName || '',
          category: po.items?.[0]?.category || '',
          productName: po.items?.[0]?.productName || '',
          title: `Approved PO ${po.poNumber} (${po.vendor?.companyName || 'Vendor'})`,
          summary: `Procurement team approved ${po.poNumber} for ${po.items?.[0]?.quantity || 1} × ${
            po.items?.[0]?.productName || 'item'
          } (₹${Number(po.totalValue).toLocaleString('en-IN')}).`,
          structuredData: { poNumber: po.poNumber, totalValue: po.totalValue },
          confidence: 95,
          sourceMission: reqDoc.mission,
          createdBy: user._id,
          context: `Human approval ${reqDoc.requestCode}`,
        });
      }
    } else if (
      reqDoc.actionType === 'Send Vendor Email' &&
      reqDoc.targetModel === 'NegotiationHistory' &&
      reqDoc.targetId
    ) {
      const neg = await NegotiationHistory.findByIdAndUpdate(
        reqDoc.targetId,
        {
          status: 'Confirmed & Sent',
          confirmedByUser: true,
          sentAt: new Date(),
        },
        { new: true }
      ).populate('vendor');

      if (neg) {
        executionOutcome = `Negotiation message to ${neg.vendor?.companyName || 'Vendor'} confirmed & marked sent.`;
        await storeBusinessMemory({
          company: reqDoc.company,
          scope: 'user',
          memoryKey: `approval_neg_${neg._id}`,
          memoryType: 'negotiation_outcome',
          vendor: neg.vendor?._id,
          vendorName: neg.vendor?.companyName || '',
          productName: neg.productName,
          title: `Negotiation Sent to ${neg.vendor?.companyName || 'Vendor'}`,
          summary: `Approved negotiation outreach targeting ₹${Number(neg.targetPrice).toLocaleString(
            'en-IN'
          )}/unit (from ₹${Number(neg.currentPrice).toLocaleString('en-IN')}/unit) for ${neg.productName}.`,
          structuredData: { currentPrice: neg.currentPrice, targetPrice: neg.targetPrice },
          confidence: 88,
          sourceMission: reqDoc.mission,
          createdBy: user._id,
          context: `Approved vendor negotiation ${reqDoc.requestCode}`,
        });
      }
    } else if (
      reqDoc.actionType === 'Vendor Status Change' &&
      reqDoc.targetModel === 'Vendor' &&
      reqDoc.targetId
    ) {
      const nextStatus = reqDoc.executionPayload?.nextStatus || 'Active';
      const v = await Vendor.findByIdAndUpdate(reqDoc.targetId, { status: nextStatus }, { new: true });
      if (v) {
        executionOutcome = `Vendor ${v.companyName} status updated to ${nextStatus}.`;
      }
    }
  } else {
    // Rejected path
    if (reqDoc.targetModel === 'PurchaseOrder' && reqDoc.targetId) {
      await PurchaseOrder.findByIdAndUpdate(reqDoc.targetId, {
        status: 'Cancelled',
        approvalNotes: notes || `Rejected via Approval Center (${reqDoc.requestCode})`,
      });
      executionOutcome = 'Linked Purchase Order draft marked Cancelled.';
    }
  }

  await AgentExecutionLog.create({
    mission: reqDoc.mission,
    missionCode: reqDoc.requestCode,
    agentId: 'execution_agent',
    agentName: reqDoc.agentResponsible,
    eventType: 'APPROVAL_DECIDED',
    status: decision === 'Approved' ? 'Completed' : 'Failed',
    message: `Human ${decision} "${reqDoc.title}" by ${user.name}. ${executionOutcome}`,
  });

  return { approval: reqDoc, executionOutcome };
};

module.exports = {
  createApprovalRequest,
  decideApprovalRequest,
};
