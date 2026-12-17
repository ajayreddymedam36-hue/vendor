import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Rocket,
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  Loader2,
  Check,
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatToolLabel, formatEventLabel, cleanLogMessage } from '../utils/agentLabels';

const statusStyles = {
  Idle: 'bg-slate-100 text-slate-700 border-slate-200',
  Planning: 'bg-violet-100 text-violet-800 border-violet-200',
  Running: 'bg-blue-100 text-blue-800 border-blue-200',
  Completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Failed: 'bg-rose-100 text-rose-800 border-rose-200',
  'Awaiting Approval': 'bg-amber-100 text-amber-800 border-amber-200',
};

const AgentCommandCenterPage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    try {
      const res = await api.get('/agents/command-center');
      setData(res.data.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const status = data?.orchestrator?.status;
    if (status === 'Planning' || status === 'Running') {
      const timer = setInterval(loadStatus, 1200);
      return () => clearInterval(timer);
    }
  }, [data?.orchestrator?.status, loadStatus]);

  if (loading) return <LoadingSpinner label="Loading Agent Command Center..." />;
  if (!data) return null;

  const { orchestrator, agents, timeline } = data;

  return (
    <div className="space-y-6">
      {/* Master Orchestrator Hero Panel */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0B1120] via-[#111C35] to-[#1E1B4B] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 px-3 py-1 text-xs font-bold text-blue-300 ring-1 ring-blue-400/30">
                <Cpu className="h-3.5 w-3.5" /> {orchestrator.name}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusStyles[orchestrator.status] || statusStyles.Idle}`}>
                {orchestrator.status}
              </span>
              {orchestrator.activeMissionCode && (
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-slate-200">
                  {orchestrator.activeMissionCode}
                </span>
              )}
            </div>
            <h2 className="mt-3 text-xl font-extrabold tracking-tight">
              {orchestrator.objective || 'Autonomous Procurement Coordination'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{orchestrator.summary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadStatus}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/60 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/missions')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:opacity-95"
            >
              <Rocket className="h-4 w-4" /> Start Procurement Mission
            </button>
          </div>
        </div>

        {/* Agent Workflow Pipeline Strip */}
        <div className="mt-6 grid grid-cols-1 gap-2 md:grid-cols-5">
          {agents.map((ag, idx) => (
            <div key={ag.id} className="relative flex items-center">
              <div className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-blue-300">Step {idx + 1}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusStyles[ag.status] || statusStyles.Idle}`}>
                    {ag.status}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-bold text-white">{ag.shortName}</p>
                <p className="mt-0.5 truncate text-[10px] text-slate-400">
                  {ag.toolCalls?.length ? `${ag.toolCalls.length} action(s) completed` : 'Ready'}
                </p>
              </div>
              {idx < agents.length - 1 && (
                <ArrowRight className="mx-1 hidden h-4 w-4 shrink-0 text-blue-400 md:block" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Five Specialized Agents Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {agents.map((ag) => (
          <div key={ag.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{ag.name}</h3>
                <p className="mt-0.5 text-[11px] text-slate-500">{ag.role}</p>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusStyles[ag.status] || statusStyles.Idle}`}>
                {ag.status === 'Running' && <Loader2 className="h-3 w-3 animate-spin" />}
                {ag.status === 'Completed' && <CheckCircle2 className="h-3 w-3" />}
                {ag.status === 'Failed' && <AlertCircle className="h-3 w-3" />}
                {ag.status}
              </span>
            </div>

            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
              <p className="text-[10px] font-semibold uppercase text-slate-400">Assigned Task</p>
              <p className="mt-0.5 font-medium text-slate-800">{ag.currentTask}</p>
            </div>

            {ag.handoffSummary && (
              <div className="mt-2.5 rounded-xl border border-blue-100 bg-blue-50/40 p-3 text-xs text-slate-700">
                <p className="text-[10px] font-bold uppercase text-blue-700">Outcome</p>
                <p className="mt-0.5 leading-relaxed">{ag.handoffSummary}</p>
              </div>
            )}

            {ag.toolCalls && ag.toolCalls.length > 0 && (
              <div className="mt-3 flex-1 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase text-slate-400">Completed Actions</p>
                {ag.toolCalls.map((tc, i) => (
                  <div key={i} className="flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <div>
                      <span className="font-semibold text-slate-900">{formatToolLabel(tc.toolName)}</span>
                      <p className="text-slate-600">{tc.outputSummary}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {ag.errors?.length > 0 && (
              <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                Errors: {ag.errors.length} (Attempts: {ag.attempts})
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Live Execution Timeline */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4.5 w-4.5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">Recent Agent Activity</h3>
          </div>
          <button
            type="button"
            onClick={() => navigate('/agent-history')}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            View Full History →
          </button>
        </div>
        {timeline.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No mission activity yet. Start a Procurement Mission to watch the agents collaborate.
          </p>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {timeline.slice(0, 15).map((ev) => (
              <div key={ev._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{ev.agentName}</span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                      {ev.toolName ? formatToolLabel(ev.toolName) : formatEventLabel(ev.eventType)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600">{cleanLogMessage(ev.message)}</p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">
                  {new Date(ev.createdAt).toLocaleTimeString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AgentCommandCenterPage;
