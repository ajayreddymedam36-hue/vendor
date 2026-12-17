const ApprovalRequest = require('../models/ApprovalRequest');
const Vendor = require('../models/Vendor');
const { decideApprovalRequest, createApprovalRequest } = require('../services/approvalService');

const getApprovals = async (req, res, next) => {
  try {
    const { status = 'All' } = req.query;
    const filter = { company: req.user.company || 'NexaTech Manufacturing' };
    if (status && status !== 'All') filter.status = status;

    const [approvals, pendingCount] = await Promise.all([
      ApprovalRequest.find(filter)
        .populate('mission', 'missionCode objective')
        .populate('decidedBy', 'name role')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      ApprovalRequest.countDocuments({ ...filter, status: 'Pending' }),
    ]);

    res.json({
      success: true,
      data: approvals,
      pendingCount,
    });
  } catch (error) {
    next(error);
  }
};

const decideApproval = async (req, res, next) => {
  try {
    const { decision, notes = '' } = req.body;
    const result = await decideApprovalRequest({
      requestId: req.params.id,
      decision,
      notes,
      user: req.user,
    });

    res.json({
      success: true,
      data: result,
      message: `${result.approval.requestCode} ${decision.toLowerCase()}. ${result.executionOutcome}`,
    });
  } catch (error) {
    next(error);
  }
};

const requestVendorStatusApproval = async (req, res, next) => {
  try {
    const { vendorId, nextStatus, reason = '' } = req.body;
    const vendor = await Vendor.findById(vendorId).lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const reqDoc = await createApprovalRequest({
      actionType: 'Vendor Status Change',
      agentResponsible: 'Risk Intelligence Agent',
      title: `Change ${vendor.companyName} status: ${vendor.status} → ${nextStatus}`,
      description: reason || `Requested status transition for ${vendor.companyName}.`,
      supportingEvidence: {
        currentStatus: vendor.status,
        nextStatus,
        qualityRating: vendor.qualityRating,
        deliveryRating: vendor.deliveryRating,
      },
      targetModel: 'Vendor',
      targetId: vendor._id,
      executionPayload: { nextStatus },
      requestedBy: req.user._id,
      company: req.user.company || 'NexaTech Manufacturing',
    });

    res.status(201).json({
      success: true,
      data: reqDoc,
      message: 'Vendor status change queued for approval.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getApprovals,
  decideApproval,
  requestVendorStatusApproval,
};
