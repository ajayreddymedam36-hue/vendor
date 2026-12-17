import React, { useEffect, useState, useCallback } from 'react';
import { Radar, Play, Save, Check, Clock, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import Badge from '../components/ui/Badge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDate, getRiskBadgeClasses } from '../utils/formatters';

const ProactiveAlertsPage = () => {
  const [config, setConfig] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [monitorLogs, setMonitorLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/monitoring');
      setConfig(res.data.data.config);
      setAlerts(res.data.data.alerts || []);
      setMonitorLogs(res.data.data.monitorLogs || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      const res = await api.put('/monitoring/config', {
        enabled: config.enabled,
        intervalMinutes: Number(config.intervalMinutes),
        rules: config.rules,
      });
      setConfig(res.data.data);
      setFeedback(res.data.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRunSweep = async () => {
    setSweeping(true);
    setFeedback('');
    try {
      const res = await api.post('/monitoring/run');
      setFeedback(res.data.message);
      await loadData();
    } finally {
      setSweeping(false);
    }
  };

  const handleResolveAlert = async (id) => {
    await api.patch(`/alerts/${id}/resolve`);
    await loadData();
  };

  if (loading || !config) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Proactive Agentic Monitoring & Alerts</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Scheduled background agents automatically inspect contract renewals, delayed POs, declining vendor scores, complaints, and quotation spikes.
          </p>
        </div>

        <button
          type="button"
          disabled={sweeping}
          onClick={handleRunSweep}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {sweeping ? 'Running Agent Sweep...' : 'Run Monitoring Sweep Now'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Configurable Monitoring Rules & Schedule */}
      <form
        onSubmit={handleSaveSchedule}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900">Configurable Monitoring Schedule & Thresholds</h3>
          <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Enable Scheduled Monitoring
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Frequency (Minutes)</label>
            <select
              value={config.intervalMinutes}
              onChange={(e) => setConfig({ ...config, intervalMinutes: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              <option value={5}>Every 5 minutes</option>
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
              <option value={60}>Every 60 minutes</option>
              <option value={360}>Every 6 hours</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Contract Window (Days)</label>
            <input
              type="number"
              min={1}
              value={config.rules?.contractRenewalWindowDays ?? 30}
              onChange={(e) =>
                setConfig({
                  ...config,
                  rules: { ...config.rules, contractRenewalWindowDays: Number(e.target.value) },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Price Spike Trigger (%)</label>
            <input
              type="number"
              min={1}
              value={config.rules?.priceSpikeThresholdPercent ?? 10}
              onChange={(e) =>
                setConfig({
                  ...config,
                  rules: { ...config.rules, priceSpikeThresholdPercent: Number(e.target.value) },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Min Score Threshold</label>
            <input
              type="number"
              min={10}
              max={95}
              value={config.rules?.minPerformanceScoreThreshold ?? 72}
              onChange={(e) =>
                setConfig({
                  ...config,
                  rules: { ...config.rules, minPerformanceScoreThreshold: Number(e.target.value) },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> Last Sweep:{' '}
            {config.lastRunAt ? new Date(config.lastRunAt).toLocaleString('en-IN') : 'Never'}
          </span>
          {config.lastRunSummary && (
            <span>
              Last Findings: <strong>{config.lastRunSummary.findingsCount}</strong> ({config.lastRunSummary.triggeredBy})
            </span>
          )}
        </div>
      </form>

      {/* Alerts & Agent Monitor Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-4.5 w-4.5 text-rose-600" />
            <h3 className="text-sm font-bold text-slate-900">Active & Historical Proactive Alerts ({alerts.length})</h3>
          </div>
          <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
            {alerts.map((a) => (
              <div
                key={a._id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                  a.isResolved ? 'border-slate-100 bg-slate-50 opacity-70' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {a.category}
                    </span>
                    <Badge
                      className={getRiskBadgeClasses(
                        a.severity === 'critical'
                          ? 'Critical'
                          : a.severity === 'high'
                            ? 'High'
                            : a.severity === 'medium'
                              ? 'Medium'
                              : 'Low'
                      )}
                    >
                      {a.severity.toUpperCase()}
                    </Badge>
                    <span className="font-bold text-slate-900">{a.title}</span>
                    <span className="text-[10px] text-slate-400">{formatDate(a.alertDate)}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{a.description}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-blue-700">Action: {a.recommendedAction}</p>
                </div>
                {!a.isResolved ? (
                  <button
                    type="button"
                    onClick={() => handleResolveAlert(a._id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Resolve
                  </button>
                ) : (
                  <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    Resolved
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Agent Sweep Execution Log</h3>
          <div className="max-h-[480px] space-y-2 overflow-y-auto text-xs">
            {monitorLogs.length === 0 ? (
              <p className="py-8 text-center text-slate-400">
                Click "Run Monitoring Sweep Now" to trigger automated agent inspections.
              </p>
            ) : (
              monitorLogs.map((l) => (
                <div key={l._id} className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-bold text-slate-700">{l.agentName}</span>
                    <span>{new Date(l.createdAt).toLocaleTimeString('en-IN')}</span>
                  </div>
                  <p className="mt-1 text-slate-700">{l.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProactiveAlertsPage;
