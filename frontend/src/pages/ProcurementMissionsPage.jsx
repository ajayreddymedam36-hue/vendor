import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Rocket,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Brain,
  FileCheck2,
  TrendingDown,
  Mail,
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatINR, formatDate } from '../utils/formatters';
import { formatToolLabel, formatEventLabel, cleanLogMessage } from '../utils/agentLabels';

const PRESET_OBJECTIVES = [
  'Purchase 100 laptops. Find the best supplier, compare quotations, check reliability, identify risks, negotiate a better price and prepare the purchase order.',
  'Compare PCB controller quotations for 500 units, evaluate supplier performance, and calculate potential savings.',
  'Check reliability and assess supplier risks for SS304 Industrial Fasteners Kit and negotiate a better price.',
];

const statusBadge = {
  Idle: 'bg-slate-100 text-slate-700',
  Planning: 'bg-violet-100 text-violet-800',
  Running: 'bg-blue-100 text-blue-800',
  Completed: 'bg-emerald-100 text-emerald-800',
  Failed: 'bg-rose-100 text-rose-800',
  'Awaiting Approval': 'bg-amber-100 text-amber-800',
};

const ProcurementMissionsPage = () => {
  const navigate = useNavigate();
  const [missions, setMissions] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [activeDetails, setActiveDetails] = useState(null);
  const [objective, setObjective] = useState(PRESET_OBJECTIVES[0]);
  const [launching, setLaunching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [expandedStep, setExpandedStep] = useState(null);
  const [showLogs, setShowLogs] = useState(false);

  const loadMissions = useCallback(async (preferId = null) => {
    try {
      const res = await api.get('/missions');
      const list = res.data.data || [];
      setMissions(list);
      const targetId = preferId || selectedId || list[0]?._id || null;
      if (targetId) {
        setSelectedId(targetId);
        const detRes = await api.get(`/missions/${targetId}`);
        setActiveDetails(detRes.data.data);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadMissions();
  }, []); // initial load

  // Poll while active mission is Planning or Running
  useEffect(() => {
    const status = activeDetails?.mission?.status;
    if (status === 'Planning' || status === 'Running') {
      const timer = setInterval(async () => {
        const detRes = await api.get(`/missions/${activeDetails.mission._id}`);
        setActiveDetails(detRes.data.data);
        if (!['Planning', 'Running'].includes(detRes.data.data.mission.status)) {
          loadMissions(activeDetails.mission._id);
        }
      }, 900);
      return () => clearInterval(timer);
    }
  }, [activeDetails?.mission?.status, activeDetails?.mission?._id, loadMissions]);

  const handleStartMission = async (e) => {
    e.preventDefault();
    if (!objective.trim() || launching) return;
    setLaunching(true);
    try {
      const res = await api.post('/missions', { objective });
      const created = res.data.data;
      setSelectedId(created._id);
      await loadMissions(created._id);
    } finally {
      setLaunching(false);
    }
  };

  const handleSelectMission = async (id) => {
    setSelectedId(id);
    const res = await api.get(`/missions/${id}`);
    setActiveDetails(res.data.data);
  };

  const handleRetryStep = async (missionId, stepNumber) => {
    await api.post(`/missions/${missionId}/retry`, { stepNumber });
    await loadMissions(missionId);
  };

  if (loading) return <LoadingSpinner />;

  const mission = activeDetails?.mission || null;
  const logs = activeDetails?.logs || [];

  return (
    <div className="space-y-6">
      {/* Start Procurement Mission Launcher */}
      <div className="rounded-2xl border border-blue-200/80 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Rocket className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">Start Autonomous Procurement Mission</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Enter a natural-language procurement objective. The Master Orchestrator dynamically plans tasks, delegates to specialized agents, runs deterministic tools, and routes consequential actions for human approval.
        </p>

        <form onSubmit={handleStartMission} className="mt-4 space-y-3">
          <textarea
            rows={2}
            required
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="e.g., Purchase 100 laptops. Find the best supplier, compare quotations, check reliability, identify risks, negotiate a better price and prepare the purchase order."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {PRESET_OBJECTIVES.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setObjective(p)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
                >
                  Preset #{idx + 1}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={launching || !objective.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md hover:opacity-95 disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" />
              {launching ? 'Launching Mission...' : 'Start Procurement Mission'}
            </button>
          </div>
        </form>
      </div>

      {/* Mission History Selector + Active Mission Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Left: Mission History List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
            Missions ({missions.length})
          </h3>
          {missions.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Launch your first procurement mission above.
            </p>
          ) : (
            <div className="space-y-2">
              {missions.map((m) => (
                <button
                  key={m._id}
                  type="button"
                  onClick={() => handleSelectMission(m._id)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    m._id === selectedId
                      ? 'border-blue-500 bg-blue-50/50'
                      : 'border-slate-100 bg-slate-50/60 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-slate-900">{m.missionCode}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge[m.status] || statusBadge.Idle}`}>
                      {m.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{m.objective}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{formatDate(m.createdAt)}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Mission Orchestration & Report */}
        <div className="space-y-6 lg:col-span-3">
          {!mission ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-500">
              Select or launch a procurement mission to view live multi-agent orchestration.
            </div>
          ) : (
            <>
              {/* Orchestrator Plan Header */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-blue-700">{mission.missionCode}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusBadge[mission.status]}`}>
                        {(mission.status === 'Planning' || mission.status === 'Running') && (
                          <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
                        )}
                        {mission.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-slate-900">{mission.objective}</p>
                    <p className="mt-1 text-xs text-slate-600">{mission.orchestratorSummary}</p>
                  </div>
                  {mission.approvalRequests?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => navigate('/approvals')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Review {mission.approvalRequests.length} Approval Request(s)
                    </button>
                  )}
                </div>

                {/* Retrieved Business Memory */}
                {mission.memoryUsed?.length > 0 && (
                  <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50/40 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-violet-800">
                      <Brain className="h-3.5 w-3.5" /> Persistent Agent Memory Applied ({mission.memoryUsed.length})
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {mission.memoryUsed.slice(0, 3).map((mem, idx) => (
                        <span key={idx} className="rounded-lg bg-white px-2.5 py-1 text-[11px] text-slate-700 ring-1 ring-violet-200">
                          {mem.title}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Agent Execution Plan Steps */}
              <div className="space-y-3">
                {mission.plan.map((step) => {
                  const isOpen = expandedStep === step.stepNumber;
                  return (
                    <div key={step.stepNumber} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0B1120] text-xs font-bold text-white">
                            {step.stepNumber}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              {step.agentName} <span className="font-normal text-slate-500">· {step.taskTitle}</span>
                            </p>
                            <p className="text-[11px] text-slate-500">{step.rationale}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadge[step.status]}`}>
                            {step.status}
                          </span>
                          {step.status === 'Failed' && (
                            <button
                              type="button"
                              onClick={() => handleRetryStep(mission._id, step.stepNumber)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              <RefreshCw className="h-3 w-3" /> Retry
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedStep(isOpen ? null : step.stepNumber)}
                            className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
                          >
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      {step.handoffSummary && (
                        <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <strong>Result:</strong> {step.handoffSummary}
                        </p>
                      )}

                      {isOpen && (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
                          <p className="font-bold text-slate-800">
                            Actions Completed ({step.toolCalls?.length || 0})
                          </p>
                          {(step.toolCalls || []).map((tc, i) => (
                            <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                              <span className="font-semibold text-blue-700">{formatToolLabel(tc.toolName)}</span>
                              <p className="mt-1 text-slate-700">{tc.outputSummary}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Final Mission Report */}
              {mission.finalReport && (
                <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/20 to-blue-50/30 p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" /> FINAL MISSION REPORT
                      </span>
                      <h3 className="mt-2 text-lg font-extrabold text-slate-900">
                        {mission.finalReport.recommendedVendor
                          ? `Recommended Supplier: ${mission.finalReport.recommendedVendor.vendorName}`
                          : 'Mission Assessment Complete'}
                      </h3>
                    </div>
                    {mission.finalReport.recommendedVendor && (
                      <div className="rounded-2xl bg-[#0B1120] px-4 py-2.5 text-center text-white">
                        <p className="text-[10px] uppercase text-blue-300">Composite Score</p>
                        <p className="text-2xl font-extrabold">
                          {mission.finalReport.recommendedVendor.finalScore}/100
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
                    {mission.finalReport.recommendedVendor && (
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="flex items-center gap-1.5 font-bold text-slate-900">
                          <TrendingDown className="h-4 w-4 text-emerald-600" /> Order & Savings
                        </p>
                        <p className="mt-2 text-slate-700">
                          Qty: <strong>{mission.finalReport.recommendedVendor.quantity}</strong> · Unit:{' '}
                          <strong>{formatINR(mission.finalReport.recommendedVendor.unitPrice)}</strong>
                        </p>
                        <p className="mt-1 text-slate-700">
                          Total (incl. GST):{' '}
                          <strong>{formatINR(mission.finalReport.recommendedVendor.totalAmount)}</strong>
                        </p>
                        {mission.finalReport.savingsAnalysis?.savingsVsHighest > 0 && (
                          <p className="mt-1 font-semibold text-emerald-700">
                            Saves {formatINR(mission.finalReport.savingsAnalysis.savingsVsHighest)} vs highest bid
                          </p>
                        )}
                      </div>
                    )}

                    {mission.finalReport.negotiationStrategy && (
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="flex items-center gap-1.5 font-bold text-slate-900">
                          <Mail className="h-4 w-4 text-violet-600" /> Negotiation Strategy
                        </p>
                        <p className="mt-2 text-slate-700">
                          Target Price:{' '}
                          <strong>{formatINR(mission.finalReport.negotiationStrategy.suggestedTargetPrice)}</strong>{' '}
                          (-{mission.finalReport.negotiationStrategy.discountPercent}%)
                        </p>
                        <p className="mt-1 font-semibold text-violet-700">
                          Extra Savings:{' '}
                          {formatINR(mission.finalReport.negotiationStrategy.projectedNegotiationSavings)}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">Email draft queued for approval</p>
                      </div>
                    )}

                    {mission.finalReport.draftPurchaseOrder && (
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="flex items-center gap-1.5 font-bold text-slate-900">
                          <FileCheck2 className="h-4 w-4 text-blue-600" /> Draft Purchase Order
                        </p>
                        <p className="mt-2 font-bold text-blue-700">
                          {mission.finalReport.draftPurchaseOrder.poNumber}
                        </p>
                        <p className="mt-1 text-slate-700">
                          Value: <strong>{formatINR(mission.finalReport.draftPurchaseOrder.totalValue)}</strong>
                        </p>
                        <p className="mt-1 text-[11px] font-semibold text-amber-700">
                          Status: {mission.finalReport.draftPurchaseOrder.status}
                        </p>
                      </div>
                    )}
                  </div>

                  {mission.finalReport.consistencyChecks?.length > 0 && (
                    <div className="mt-4 space-y-1.5 text-xs">
                      {mission.finalReport.consistencyChecks.map((chk, idx) => (
                        <div key={idx} className="flex items-start gap-2 rounded-xl bg-white/90 px-3 py-2 text-slate-700 ring-1 ring-slate-200">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{chk}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {mission.finalReport.missingInformation?.length > 0 && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      <p className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4" /> Missing Information Flagged
                      </p>
                      <ul className="mt-1 list-disc pl-5">
                        {mission.finalReport.missingInformation.map((mi, idx) => (
                          <li key={idx}>{mi}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Activity Timeline */}
              {logs.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Mission Activity Timeline ({logs.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowLogs((v) => !v)}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      {showLogs ? 'Hide Details' : 'Show Details'}
                    </button>
                  </div>
                  {showLogs && (
                    <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs">
                      {logs.map((l) => (
                        <div key={l._id} className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                          <div>
                            <span className="font-bold text-slate-900">{l.agentName}</span>{' '}
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                              {l.toolName ? formatToolLabel(l.toolName) : formatEventLabel(l.eventType)}
                            </span>{' '}
                            <span className="text-slate-700">{cleanLogMessage(l.message)}</span>
                          </div>
                          <span className="shrink-0 text-[10px] text-slate-400">
                            {new Date(l.createdAt).toLocaleTimeString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProcurementMissionsPage;
