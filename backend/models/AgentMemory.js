const mongoose = require('mongoose');

const agentMemorySchema = new mongoose.Schema(
  {
    company: {
      type: String,
      default: 'NexaTech Manufacturing',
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
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

agentMemorySchema.index({ company: 1, memoryType: 1, createdAt: -1 });

module.exports = mongoose.model('AgentMemory', agentMemorySchema);
