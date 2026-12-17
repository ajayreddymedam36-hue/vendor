const mongoose = require('mongoose');

const approvalRequestSchema = new mongoose.Schema(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    mission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProcurementMission',
      default: null,
    },
    actionType: {
      type: String,
      enum: [
        'Purchase Order Approval',
        'Send Vendor Email',
        'Vendor Status Change',
        'Procurement Expenditure',
        'Finalize Purchasing Decision',
      ],
      required: true,
    },
    agentResponsible: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    supportingEvidence: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    estimatedFinancialImpact: {
      type: Number,
      default: 0,
    },
    targetModel: {
      type: String,
      enum: ['PurchaseOrder', 'NegotiationHistory', 'Vendor', 'Quotation', 'None'],
      default: 'None',
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    executionPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    decisionNotes: {
      type: String,
      default: '',
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    company: {
      type: String,
      default: 'NexaTech Manufacturing',
    },
  },
  { timestamps: true }
);

approvalRequestSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('ApprovalRequest', approvalRequestSchema);
