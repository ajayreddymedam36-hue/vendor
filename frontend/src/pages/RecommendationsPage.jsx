import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
  Edit3,
  Sliders,
  ClipboardPlus,
  TrendingDown,
  RotateCcw,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatINR, getStatusBadgeClasses } from '../utils/formatters';

const RecommendationsPage = () => {
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  // Override Modal
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // What-If Simulator State
  const [simOpen, setSimOpen] = useState(false);
  const [simOverrides, setSimOverrides] = useState({});
  const [simWeights, setSimWeights] = useState({ price: 0.3, delivery: 0.25, quality: 0.25, reliability: 0.2 });
  const [simResult, setSimResult] = useState(null);
  const [simRunning, setSimRunning] = useState(false);

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/recommendations');
      setGroups(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const activeGroup = groups[activeIndex] || null;

  const openSimulator = () => {
    if (!activeGroup) return;
    const init = {};
    activeGroup.ranked.forEach((r) => {
      init[r.quotationId] = {
        unitPrice: r.unitPrice,
        deliveryDays: r.deliveryDays,
        qualityRating: r.scores.qualityScore,
        reliabilityRating: r.scores.reliabilityScore,
      };
    });
    setSimOverrides(init);
    setSimWeights({ price: 0.3, delivery: 0.25, quality: 0.25, reliability: 0.2 });
    setSimResult(null);
    setSimOpen(true);
  };

  const runSimulation = async () => {
    if (!activeGroup) return;
    setSimRunning(true);
    try {
      const res = await api.post('/recommendations/simulate', {
        quotationIds: activeGroup.ranked.map((r) => r.quotationId),
        overrides: simOverrides,
        weights: simWeights,
      });
      setSimResult(res.data.data);
    } finally {
      setSimRunning(false);
    }
  };

  const handleDecision = async (quotationId, decision, computedScore, reason = '') => {
    await api.post(`/recommendations/${quotationId}/decision`, {
      decision,
      overrideReason: reason,
      computedScore,
    });
    setActionMsg(`Recommendation decision (${decision}) saved in MongoDB.`);
    setOverrideTarget(null);
    setOverrideReason('');
    await loadRecommendations();
  };

  const handleCreateDraftPO = async (candidate) => {
    const expectedDate = new Date(Date.now() + candidate.deliveryDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    await api.post('/purchase-orders', {
      vendor: candidate.vendorId,
      quotation: candidate.quotationId,
      items: [
        {
          productName: candidate.productName,
          category: candidate.category,
          quantity: candidate.quantity,
          unitPrice: candidate.unitPrice,
          taxPercent: candidate.taxPercent,
        },
      ],
      expectedDeliveryDate: expectedDate,
      paymentTerms: candidate.paymentTerms,
      notes: `Draft PO generated from VendorIQ Recommendation (Score: ${candidate.scores.finalScore}/100). Requires manager approval.`,
      status: 'Pending Approval',
    });
    navigate('/purchase-orders');
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            <h2 className="text-lg font-bold text-slate-900">Explainable AI Vendor Recommendation Engine</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Deterministic Formula: Final Score = (Price × 30%) + (Delivery × 25%) + (Quality × 25%) + (Reliability × 20%)
          </p>
        </div>
        {activeGroup && (
          <button
            type="button"
            onClick={openSimulator}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
          >
            <Sliders className="h-4 w-4" />
            Open What-If Procurement Simulator
          </button>
        )}
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {actionMsg}
        </div>
      )}

      {/* Product Group Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {groups.map((g, idx) => (
          <button
            key={g.groupName}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              idx === activeIndex
                ? 'bg-[#0B1120] text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {g.groupName} ({g.quotationCount})
          </button>
        ))}
      </div>

      {activeGroup && (
        <>
          {/* Winner Explainable Card */}
          <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-white via-blue-50/30 to-violet-50/40 p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white">
                  <Award className="h-3.5 w-3.5" /> TOP RECOMMENDED VENDOR
                </span>
                <h3 className="mt-3 text-2xl font-extrabold text-slate-900">
                  {activeGroup.bestOption?.vendorName}
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  Product: {activeGroup.bestOption?.productName} · Qty {activeGroup.bestOption?.quantity} · Unit Price{' '}
                  <strong>{formatINR(activeGroup.bestOption?.unitPrice)}</strong> · Total{' '}
                  <strong>{formatINR(activeGroup.bestOption?.totalAmount)}</strong>
                </p>
                <p className="mt-3 rounded-xl border border-blue-100 bg-white/90 p-3.5 text-xs leading-relaxed text-slate-700">
                  <strong>Explainable AI Justification:</strong> {activeGroup.explanation}
                </p>
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="rounded-2xl bg-[#0B1120] px-5 py-3 text-center text-white">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-300">VendorIQ Score</p>
                  <p className="text-3xl font-extrabold">{activeGroup.bestOption?.scores.finalScore}</p>
                  <p className="text-[10px] text-slate-400">out of 100</p>
                </div>
                {activeGroup.savingsVsHighest > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
                    <TrendingDown className="h-4 w-4" /> Saves {formatINR(activeGroup.savingsVsHighest)} vs highest bid
                  </div>
                )}
              </div>
            </div>

            {/* Human-in-the-loop Approval Actions */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-200/70 pt-4">
              <button
                type="button"
                onClick={() =>
                  handleDecision(
                    activeGroup.bestOption.quotationId,
                    'Approved',
                    activeGroup.bestOption.scores.finalScore
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" /> Approve AI Recommendation
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDecision(
                    activeGroup.bestOption.quotationId,
                    'Rejected',
                    activeGroup.bestOption.scores.finalScore
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-4 w-4" /> Reject
              </button>
              <button
                type="button"
                onClick={() => handleCreateDraftPO(activeGroup.bestOption)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <ClipboardPlus className="h-4 w-4" /> Generate Draft PO (Requires Approval)
              </button>
              {activeGroup.bestOption?.recommendationDecision?.status &&
                activeGroup.bestOption.recommendationDecision.status !== 'None' && (
                  <Badge className={getStatusBadgeClasses(activeGroup.bestOption.recommendationDecision.status)}>
                    Decision: {activeGroup.bestOption.recommendationDecision.status}
                  </Badge>
                )}
            </div>
          </div>

          {/* Ranked Breakdown Chart + Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h4 className="mb-3 text-sm font-bold text-slate-900">Weighted Score Breakdown</h4>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeGroup.ranked.map((r) => ({
                      name: r.vendorName.split(' ').slice(0, 2).join(' '),
                      Price: r.scores.priceScore,
                      Delivery: r.scores.deliveryScore,
                      Quality: r.scores.qualityScore,
                      Reliability: r.scores.reliabilityScore,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Price" fill="#2563EB" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Delivery" fill="#7C3AED" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Quality" fill="#10B981" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Reliability" fill="#0EA5E9" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Ranked Alternatives with Strengths, Weaknesses & Override */}
            <div className="space-y-3">
              {activeGroup.ranked.map((r, idx) => (
                <div key={r.quotationId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{r.vendorName}</span>
                      {r.recommendationDecision?.status && r.recommendationDecision.status !== 'None' && (
                        <Badge className={getStatusBadgeClasses(r.recommendationDecision.status)}>
                          {r.recommendationDecision.status}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        {formatINR(r.unitPrice)}/unit · {r.deliveryDays}d
                      </span>
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-extrabold text-blue-700">
                        {r.scores.finalScore}/100
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-4 gap-2 text-center text-[11px]">
                    <div className="rounded-lg bg-slate-50 py-1.5">
                      Price <strong>{r.scores.priceScore}</strong>
                    </div>
                    <div className="rounded-lg bg-slate-50 py-1.5">
                      Delivery <strong>{r.scores.deliveryScore}</strong>
                    </div>
                    <div className="rounded-lg bg-slate-50 py-1.5">
                      Quality <strong>{r.scores.qualityScore}</strong>
                    </div>
                    <div className="rounded-lg bg-slate-50 py-1.5">
                      Reliability <strong>{r.scores.reliabilityScore}</strong>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-start justify-between gap-2 text-[11px]">
                    <div className="space-y-1">
                      {r.strengths.length > 0 && (
                        <p className="text-emerald-700">
                          <strong>Strengths:</strong> {r.strengths.join(' · ')}
                        </p>
                      )}
                      {r.weaknesses.length > 0 && (
                        <p className="text-amber-700">
                          <strong>Weaknesses:</strong> {r.weaknesses.join(' · ')}
                        </p>
                      )}
                      {r.recommendationDecision?.overrideReason && (
                        <p className="text-violet-700">
                          <strong>Override Reason:</strong> {r.recommendationDecision.overrideReason}
                        </p>
                      )}
                    </div>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideTarget(r);
                          setOverrideReason('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" /> Override & Select
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Override Reason Modal */}
      <Modal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title={`Override AI Recommendation → ${overrideTarget?.vendorName}`}
        subtitle="Human-in-the-loop governance requires recording a clear justification when overriding the top-ranked vendor."
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Recorded Override Reason *</label>
            <textarea
              rows={3}
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="e.g., Urgent plant breakdown requires 4-day express delivery / Strategic regional vendor allocation..."
              className="w-full rounded-xl border border-slate-200 p-3 outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOverrideTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!overrideReason.trim()}
              onClick={() =>
                handleDecision(
                  overrideTarget.quotationId,
                  'Overridden',
                  overrideTarget.scores.finalScore,
                  overrideReason
                )
              }
              className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
            >
              Confirm Override
            </button>
          </div>
        </div>
      </Modal>

      {/* What-If Procurement Simulator Modal */}
      <Modal
        open={simOpen}
        onClose={() => setSimOpen(false)}
        title="What-If Procurement Simulator"
        subtitle="Adjust vendor unit prices, delivery timelines, quality assumptions, or formula weights to test how the AI recommendation changes."
        maxWidth="max-w-4xl"
      >
        {activeGroup && (
          <div className="space-y-5 text-xs">
            {/* Weight controls */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-bold text-slate-900">Scoring Priority Weights</p>
                <button
                  type="button"
                  onClick={() => setSimWeights({ price: 0.3, delivery: 0.25, quality: 0.25, reliability: 0.2 })}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600"
                >
                  <RotateCcw className="h-3 w-3" /> Reset 30/25/25/20
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ['price', 'Price'],
                  ['delivery', 'Delivery'],
                  ['quality', 'Quality'],
                  ['reliability', 'Reliability'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <div className="flex justify-between font-semibold text-slate-700">
                      <span>{label}</span>
                      <span>{Math.round(simWeights[key] * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(simWeights[key] * 100)}
                      onChange={(e) =>
                        setSimWeights({ ...simWeights, [key]: Number(e.target.value) / 100 })
                      }
                      className="mt-1 w-full accent-blue-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Candidate Parameter Controls */}
            <div className="space-y-3">
              {activeGroup.ranked.map((r) => {
                const ov = simOverrides[r.quotationId] || {};
                return (
                  <div key={r.quotationId} className="rounded-xl border border-slate-200 p-3.5">
                    <p className="mb-2 font-bold text-slate-900">{r.vendorName}</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="text-[11px] text-slate-500">Unit Price (₹)</label>
                        <input
                          type="number"
                          value={ov.unitPrice ?? r.unitPrice}
                          onChange={(e) =>
                            setSimOverrides({
                              ...simOverrides,
                              [r.quotationId]: { ...ov, unitPrice: Number(e.target.value) },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">Delivery (Days)</label>
                        <input
                          type="number"
                          min={1}
                          value={ov.deliveryDays ?? r.deliveryDays}
                          onChange={(e) =>
                            setSimOverrides({
                              ...simOverrides,
                              [r.quotationId]: { ...ov, deliveryDays: Number(e.target.value) },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">Quality (0-100)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ov.qualityRating ?? r.scores.qualityScore}
                          onChange={(e) =>
                            setSimOverrides({
                              ...simOverrides,
                              [r.quotationId]: { ...ov, qualityRating: Number(e.target.value) },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">Reliability (0-100)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ov.reliabilityRating ?? r.scores.reliabilityScore}
                          onChange={(e) =>
                            setSimOverrides({
                              ...simOverrides,
                              [r.quotationId]: { ...ov, reliabilityRating: Number(e.target.value) },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={simRunning}
                onClick={runSimulation}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 font-semibold text-white"
              >
                {simRunning ? 'Simulating...' : 'Run What-If Simulation'}
              </button>
            </div>

            {simResult && (
              <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    Simulated Winner: {simResult.simulated.bestOption?.vendorName} (
                    {simResult.simulated.bestOption?.scores.finalScore}/100)
                  </p>
                  {simResult.winnerChanged ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      Winner Changed from {simResult.baselineBestVendor}!
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      Same Top Choice ({simResult.baselineBestVendor})
                    </span>
                  )}
                </div>
                <p className="mt-2 text-slate-700">{simResult.simulated.explanation}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RecommendationsPage;
