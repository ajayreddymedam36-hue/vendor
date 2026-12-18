const mongoose = require('mongoose');

const toolCallRecordSchema = new mongoose.Schema(
  {
    toolName: { type: String, required: true },
    input: { type: mongoose.Schema.Types.Mixed, default: {} },
    outputSummary: { type: String, default: '' },
    outputData: { type: mongoose.Schema.Types.Mixed, default: null },
    status: { type: String, enum: ['success', 'failed'], default: 'success' },
    error: { type: String, default: '' },
    durationMs: { type: Number, default: 0 },
    calledAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const missionStepSchema = new mongoose.Schema(
  {
    stepNumber: { type: Number, required: true },
    agentId: {
      type: String,
      enum: [
        'quotation_agent',
        'performance_agent',
        'risk_agent',
        'negotiation_agent',
        'execution_agent',
      ],
      required: true,
    },
    agentName: { type: String, required: true },
    taskTitle: { type: String, required: true },
    rationale: { type: String, default: '' },
    dependsOn: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['Idle', 'Planning', 'Running', 'Completed', 'Failed', 'Awaiting Approval'],
      default: 'Idle',
    },
    toolsUsed: { type: [String], default: [] },
    toolCalls: { type: [toolCallRecordSchema], default: [] },
    output: { type: mongoose.Schema.Types.Mixed, default: null },
    handoffSummary: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    maxRetries: { type: Number, default: 2 },
    errors: { type: [String], default: [] },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const procurementMissionSchema = new mongoose.Schema(
  {
    missionCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    objective: {
      type: String,
      required: [true, 'Mission objective is required'],
      trim: true,
    },
    company: {
      type: String,
      default: 'NexaTech Manufacturing',
    },
    parsedIntent: {
      productKeyword: { type: String, default: '' },
      quantity: { type: Number, default: null },
      vendorKeyword: { type: String, default: '' },
      requestedCapabilities: { type: [String], default: [] },
      planningMode: { type: String, default: 'deterministic-dynamic' },
    },
    status: {
      type: String,
      enum: ['Idle', 'Planning', 'Running', 'Completed', 'Failed', 'Awaiting Approval'],
      default: 'Planning',
    },
    orchestratorSummary: {
      type: String,
      default: '',
    },
    plan: {
      type: [missionStepSchema],
      default: [],
    },
    sharedContext: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    memoryUsed: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    memoryStatus: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    missingInformation: {
      type: [String],
      default: [],
    },
    consistencyChecks: {
      type: [String],
      default: [],
    },
    finalReport: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    approvalRequests: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ApprovalRequest',
      },
    ],
    draftPurchaseOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

procurementMissionSchema.index({ createdAt: -1, status: 1 });

module.exports = mongoose.model('ProcurementMission', procurementMissionSchema);
