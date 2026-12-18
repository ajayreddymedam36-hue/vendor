const ProcurementMission = require('../models/ProcurementMission');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const { createAndLaunchMission, retryMissionStep } = require('../agents/orchestratorService');
const { AGENT_CATALOG } = require('../agents/specializedAgents');
const { listToolCatalog } = require('../agents/toolRegistry');
const {
  listMemories,
  retainMemoryWithStatus,
  recallMemoriesWithContext,
  deleteMemoryRecord,
  getMemorySystemStatus,
} = require('../services/agentMemoryService');

const startMission = async (req, res, next) => {
  try {
    const { objective, awaitCompletion = false } = req.body;
    if (!objective || !objective.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a natural-language procurement mission objective.',
      });
    }

    const mission = await createAndLaunchMission({
      objective,
      user: req.user,
      awaitCompletion: Boolean(awaitCompletion),
    });

    res.status(201).json({
      success: true,
      data: mission,
      message: `Procurement Mission ${mission.missionCode} initiated by Master Orchestrator.`,
    });
  } catch (error) {
    next(error);
  }
};

const getMissions = async (req, res, next) => {
  try {
    const missions = await ProcurementMission.find()
      .populate('approvalRequests')
      .populate('draftPurchaseOrder', 'poNumber totalValue status')
      .populate('createdBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: missions });
  } catch (error) {
    next(error);
  }
};

const getMissionById = async (req, res, next) => {
  try {
    const [mission, logs] = await Promise.all([
      ProcurementMission.findById(req.params.id)
        .populate('approvalRequests')
        .populate({
          path: 'draftPurchaseOrder',
          populate: { path: 'vendor', select: 'companyName vendorName email' },
        })
        .populate('createdBy', 'name role')
        .lean(),
      AgentExecutionLog.find({ mission: req.params.id }).sort({ createdAt: 1 }).lean(),
    ]);

    if (!mission) {
      return res.status(404).json({ success: false, message: 'Procurement mission not found.' });
    }

    res.json({
      success: true,
      data: { mission, logs },
    });
  } catch (error) {
    next(error);
  }
};

const retryStep = async (req, res, next) => {
  try {
    const { stepNumber } = req.body;
    const updated = await retryMissionStep({
      missionId: req.params.id,
      stepNumber,
      user: req.user,
    });
    res.json({
      success: true,
      data: updated,
      message: `Retried step ${stepNumber} on mission ${updated.missionCode}.`,
    });
  } catch (error) {
    next(error);
  }
};

const getCommandCenterStatus = async (req, res, next) => {
  try {
    const [latestMission, activeMission, recentLogs, totalMissions] = await Promise.all([
      ProcurementMission.findOne().sort({ createdAt: -1 }).lean(),
      ProcurementMission.findOne({ status: { $in: ['Planning', 'Running'] } })
        .sort({ createdAt: -1 })
        .lean(),
      AgentExecutionLog.find().sort({ createdAt: -1 }).limit(40).lean(),
      ProcurementMission.countDocuments(),
    ]);

    const focusMission = activeMission || latestMission;

    const agents = Object.values(AGENT_CATALOG).map((agentDef) => {
      const step = focusMission?.plan?.find((s) => s.agentId === agentDef.id) || null;
      const agentLogs = recentLogs.filter((l) => l.agentId === agentDef.id);
      return {
        ...agentDef,
        status: step ? step.status : 'Idle',
        currentTask: step ? step.taskTitle : 'Standby — waiting for Master Orchestrator delegation',
        toolCalls: step ? step.toolCalls : [],
        handoffSummary: step ? step.handoffSummary : '',
        attempts: step ? step.attempts : 0,
        errors: step ? step.errors : [],
        recentLogCount: agentLogs.length,
      };
    });

    res.json({
      success: true,
      data: {
        orchestrator: {
          name: 'VendorIQ Master Orchestrator',
          status: focusMission ? focusMission.status : 'Idle',
          activeMissionCode: focusMission?.missionCode || null,
          activeMissionId: focusMission?._id || null,
          objective: focusMission?.objective || null,
          summary: focusMission?.orchestratorSummary || 'Ready to plan and coordinate procurement missions.',
          totalMissionsExecuted: totalMissions,
        },
        agents,
        tools: listToolCatalog(),
        timeline: recentLogs,
        focusMission,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getAgentLogs = async (req, res, next) => {
  try {
    const { agentId = 'All', eventType = 'All', missionCode = '' } = req.query;
    const filter = {};
    if (agentId && agentId !== 'All') filter.agentId = agentId;
    if (eventType && eventType !== 'All') filter.eventType = eventType;
    if (missionCode.trim()) filter.missionCode = new RegExp(missionCode.trim(), 'i');

    const logs = await AgentExecutionLog.find(filter).sort({ createdAt: -1 }).limit(150).lean();
    res.json({ success: true, data: logs });
  } catch (error) {
    next(error);
  }
};

const getMemories = async (req, res, next) => {
  try {
    const { memoryType = 'All', scope = 'all' } = req.query;
    const [memories, status] = await Promise.all([
      listMemories({
        company: req.user.company || 'NexaTech Manufacturing',
        userId: req.user._id,
        memoryType,
        scope,
      }),
      getMemorySystemStatus(req.user),
    ]);
    res.json({ success: true, data: memories, status });
  } catch (error) {
    next(error);
  }
};

const recallMemoriesEndpoint = async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.status(400).json({ success: false, message: 'Query parameter q is required.' });
    }
    const result = await recallMemoriesWithContext({
      company: req.user.company || 'NexaTech Manufacturing',
      userId: req.user._id,
      query: q,
      limit: Number(req.query.limit) || 10,
    });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const getMemoryStatus = async (req, res, next) => {
  try {
    const status = await getMemorySystemStatus(req.user);
    res.json({ success: true, data: status });
  } catch (error) {
    next(error);
  }
};

const createMemory = async (req, res, next) => {
  try {
    const outcome = await retainMemoryWithStatus({
      ...req.body,
      scope: req.body.scope === 'organization' ? 'organization' : 'user',
      company: req.user.company || 'NexaTech Manufacturing',
      createdBy: req.user._id,
      context: 'Manual memory entry via Agent Memory Manager',
    });
    res.status(201).json({
      success: true,
      data: outcome.record,
      hindsightSynced: outcome.hindsightSynced,
      warning: outcome.warning,
    });
  } catch (error) {
    next(error);
  }
};

const deleteMemory = async (req, res, next) => {
  try {
    const result = await deleteMemoryRecord({ id: req.params.id, user: req.user });
    res.json({
      success: true,
      data: result,
      message: result.hindsightDeleted
        ? 'Memory deleted from Hindsight and archived in MongoDB.'
        : 'Memory archived in MongoDB.',
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

module.exports = {
  startMission,
  getMissions,
  getMissionById,
  retryStep,
  getCommandCenterStatus,
  getAgentLogs,
  getMemories,
  recallMemoriesEndpoint,
  getMemoryStatus,
  createMemory,
  deleteMemory,
};
