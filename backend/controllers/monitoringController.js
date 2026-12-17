const Notification = require('../models/Notification');
const AgentExecutionLog = require('../models/AgentExecutionLog');
const {
  getOrCreateMonitoringConfig,
  runProactiveMonitoringSweep,
  refreshMonitoringTimer,
} = require('../services/proactiveMonitorService');

const getMonitoringStatus = async (req, res, next) => {
  try {
    const company = req.user.company || 'NexaTech Manufacturing';
    const [config, alerts, monitorLogs] = await Promise.all([
      getOrCreateMonitoringConfig(company),
      Notification.find().sort({ alertDate: -1 }).limit(60).lean(),
      AgentExecutionLog.find({
        $or: [{ missionCode: 'PROACTIVE-MONITOR' }, { agentId: 'proactive_monitor' }],
      })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        config,
        alerts,
        monitorLogs,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateMonitoringConfig = async (req, res, next) => {
  try {
    const company = req.user.company || 'NexaTech Manufacturing';
    const cfg = await getOrCreateMonitoringConfig(company);
    const { enabled, intervalMinutes, rules } = req.body;

    if (typeof enabled === 'boolean') cfg.enabled = enabled;
    if (intervalMinutes != null) cfg.intervalMinutes = Math.max(1, Math.min(1440, Number(intervalMinutes)));
    if (rules && typeof rules === 'object') {
      cfg.rules = { ...cfg.rules.toObject(), ...rules };
    }
    await cfg.save();
    await refreshMonitoringTimer();

    res.json({
      success: true,
      data: cfg,
      message: `Proactive monitoring schedule updated (${cfg.enabled ? `every ${cfg.intervalMinutes} min` : 'Paused'}).`,
    });
  } catch (error) {
    next(error);
  }
};

const triggerMonitoringSweep = async (req, res, next) => {
  try {
    const company = req.user.company || 'NexaTech Manufacturing';
    const result = await runProactiveMonitoringSweep({ company, triggeredBy: 'manual-sweep' });
    res.json({
      success: true,
      data: result,
      message: `Proactive monitoring sweep completed (${result.summary.findingsCount} condition(s) inspected).`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMonitoringStatus,
  updateMonitoringConfig,
  triggerMonitoringSweep,
};
