import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, IndianRupee, Bot, Clock } from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import { formatINR, formatDate } from '../utils/formatters';
import { formatEvidenceKey } from '../utils/agentLabels';

const ApprovalCenterPage = () => {
  const [approvals, setApprovals] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  const [decisionModal, setDecisionModal] = useState(null); // { item, decision }
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/approvals', { params: { status: statusFilter } });
      setApprovals(res.data.data || []);
      setPendingCount(res.data.pendingCount || 0);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const handleConfirmDecision = async () => {
    if (!decisionModal) return;
    setSubmitting(true);
    setFeedback('');
    try {
      const res = await api.post(`/approvals/${decisionModal.item._id}/decide`, {
        decision: decisionModal.decision,
        notes,
      });
      setFeedback(res.data.message);
      setDecisionModal(null);
      setNotes('');
      await loadApprovals();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Human-in-the-Loop Approval Center</h2>
            {pendingCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                {pendingCount} Pending
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Autonomous agents never commit funds, finalize POs, or dispatch external vendor emails without explicit human authorization.
          </p>
        </div>

        <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          {['All', 'Pending', 'Approved', 'Rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 transition ${
                statusFilter === st ? 'bg-[#0B1120] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {approvals.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No approval requests found"
          description="Launch a Procurement Mission or generate a PO draft to queue authorization requests here."
        />
      ) : (
        <div className="space-y-4">
          {approvals.map((a) => (
            <div key={a._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-700">{a.requestCode}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {a.actionType}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                      <Bot className="h-3 w-3" /> {a.agentResponsible}
                    </span>
                    {a.mission?.missionCode && (
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        Mission {a.mission.missionCode}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{a.title}</h3>
                  <p className="text-xs text-slate-600">{a.description}</p>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      a.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : a.status === 'Rejected'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {a.status}
                  </span>
                  {a.estimatedFinancialImpact > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900">
                      <IndianRupee className="h-3.5 w-3.5 text-slate-500" />
                      Impact: {formatINR(a.estimatedFinancialImpact)}
                    </span>
                  )}
                </div>
              </div>

              {/* Supporting Evidence */}
              {a.supportingEvidence && Object.keys(a.supportingEvidence).length > 0 && (
                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Supporting Evidence from Agent
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.entries(a.supportingEvidence)
                      .filter(([k]) => k !== 'emailPreview')
                      .map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200/70">
                          <span className="text-[10px] font-semibold uppercase text-slate-400">
                            {formatEvidenceKey(k)}:{' '}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {Array.isArray(v)
                              ? v.join(' · ')
                              : ['unitPrice', 'totalValue', 'currentPrice', 'targetPrice', 'projectedSavings'].includes(k)
                                ? formatINR(v)
                                : k === 'expectedDeliveryDate'
                                  ? formatDate(v)
                                  : String(v)}
                          </span>
                        </div>
                      ))}
                  </div>
                  {a.supportingEvidence.emailPreview && (
                    <div className="mt-2 rounded-lg bg-white p-3 text-[11px] whitespace-pre-line text-slate-700 ring-1 ring-slate-200">
                      {a.supportingEvidence.emailPreview}
                    </div>
                  )}
                </div>
              )}

              {/* Actions or Decision Audit */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Clock className="h-3.5 w-3.5" /> Requested {formatDate(a.createdAt)}
                </span>

                {a.status === 'Pending' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDecisionModal({ item: a, decision: 'Rejected' });
                        setNotes('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDecisionModal({ item: a, decision: 'Approved' });
                        setNotes('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve & Execute
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-600">
                    <strong>{a.status}</strong> by {a.decidedBy?.name || 'Authorized User'} on{' '}
                    {formatDate(a.decidedAt)}
                    {a.decisionNotes && ` · "${a.decisionNotes}"`}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Decision Confirmation Modal */}
      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={`${decisionModal?.decision === 'Approved' ? 'Authorize' : 'Reject'} ${decisionModal?.item?.requestCode}`}
        subtitle={decisionModal?.item?.title}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Authorization Notes (Optional)</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record approval remarks or rejection rationale..."
              className="w-full rounded-xl border border-slate-200 p-3 outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDecisionModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmDecision}
              className={`rounded-xl px-4 py-2 font-semibold text-white ${
                decisionModal?.decision === 'Approved'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {submitting ? 'Processing...' : `Confirm ${decisionModal?.decision}`}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ApprovalCenterPage;
