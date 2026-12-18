const mongoose = require('mongoose');

const agentExecutionLogSchema = new mongoose.Schema(
  {
    mission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProcurementMission',
      default: null,
    },
    missionCode: {
      type: String,
      default: 'PROACTIVE-MONITOR',
    },
    agentId: {
      type: String,
      enum: [
        'master_orchestrator',
        'quotation_agent',
        'performance_agent',
        'risk_agent',
        'negotiation_agent',
        'execution_agent',
        'proactive_monitor',
      ],
      required: true,
    },
    agentName: {
      type: String,
      required: true,
    },
    eventType: {
      type: String,
      enum: [
        'PLAN_CREATED',
        'AGENT_STARTED',
        'TOOL_CALL',
        'HANDOFF',
        'RETRY',
        'AGENT_COMPLETED',
        'AGENT_FAILED',
        'APPROVAL_REQUIRED',
        'APPROVAL_DECIDED',
        'MISSION_COMPLETED',
        'PROACTIVE_TRIGGER',
        'MEMORY_RECALLED',
        'MEMORY_RETAINED',
        'MEMORY_FALLBACK',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['Idle', 'Planning', 'Running', 'Completed', 'Failed', 'Awaiting Approval'],
      default: 'Running',
    },
    toolName: {
      type: String,
      default: null,
    },
    toolInput: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    toolOutputSummary: {
      type: String,
      default: '',
    },
    message: {
      type: String,
      required: true,
    },
    attempt: {
      type: Number,
      default: 1,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

agentExecutionLogSchema.index({ mission: 1, createdAt: 1 });
agentExecutionLogSchema.index({ agentId: 1, createdAt: -1 });

module.exports = mongoose.model('AgentExecutionLog', agentExecutionLogSchema);
