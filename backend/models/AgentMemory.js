const mongoose = require('mongoose');

const agentMemorySchema = new mongoose.Schema(
  {
    company: {
      type: String,
      default: 'NexaTech Manufacturing',
      index: true,
    },
    scope: {
      type: String,
      enum: ['user', 'organization'],
      default: 'user',
      index: true,
    },
    memoryKey: {
      type: String,
      default: '',
      index: true,
    },
    memoryType: {
      type: String,
      enum: [
        'procurement_decision',
        'vendor_preference',
        'negotiation_outcome',
        'performance_insight',
        'approved_recommendation',
        'product_requirement',
        'budget_constraint',
      ],
      required: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      default: null,
    },
    vendorName: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      default: '',
    },
    productName: {
      type: String,
      default: '',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      required: true,
    },
    structuredData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    confidence: {
      type: Number,
      min: 0,
      max: 100,
      default: 90,
    },
    sourceMission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProcurementMission',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    hindsightBankId: {
      type: String,
      default: '',
      index: true,
    },
    hindsightDocumentId: {
      type: String,
      default: '',
      index: true,
    },
    syncStatus: {
      type: String,
      enum: ['synced', 'fallback_only', 'failed', 'not_configured'],
      default: 'not_configured',
    },
    syncError: {
      type: String,
      default: '',
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

agentMemorySchema.index({ company: 1, scope: 1, createdBy: 1, isActive: 1, createdAt: -1 });
agentMemorySchema.index({ company: 1, createdBy: 1, memoryKey: 1, isActive: 1 });

module.exports = mongoose.model('AgentMemory', agentMemorySchema);
