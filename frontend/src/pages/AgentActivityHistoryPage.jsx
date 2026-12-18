import React, { useEffect, useState, useCallback } from 'react';
import { History, Brain, Plus, Trash2, Search, CheckCircle2, AlertTriangle, Lock } from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDate } from '../utils/formatters';
import { formatToolLabel, formatEventLabel, cleanLogMessage } from '../utils/agentLabels';

const AgentActivityHistoryPage = ({ defaultTab = 'logs' }) => {
  const [tab, setTab] = useState(defaultTab); // 'logs' | 'memory'

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);
  const [logs, setLogs] = useState([]);
  const [memories, setMemories] = useState([]);
  const [memoryStatus, setMemoryStatus] = useState(null);
  const [recallQuery, setRecallQuery] = useState('');
  const [recallResults, setRecallResults] = useState(null);
  const [recalling, setRecalling] = useState(false);
  const [agentFilter, setAgentFilter] = useState('All');
  const [memoryFilter, setMemoryFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [memForm, setMemForm] = useState({
    memoryType: 'vendor_preference',
    scope: 'user',
    title: '',
    summary: '',
    vendorName: '',
    productName: '',
    confidence: 90,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, mRes] = await Promise.all([
        api.get('/agents/logs', { params: { agentId: agentFilter } }),
        api.get('/agents/memory', { params: { memoryType: memoryFilter } }),
      ]);
      setLogs(lRes.data.data || []);
      setMemories(mRes.data.data || []);
      setMemoryStatus(mRes.data.status || null);
    } finally {
      setLoading(false);
    }
  }, [agentFilter, memoryFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRecallSearch = async (e) => {
    e.preventDefault();
    if (!recallQuery.trim()) return;
    setRecalling(true);
    try {
      const res = await api.get('/agents/memory/recall', { params: { q: recallQuery.trim() } });
      setRecallResults(res.data.data || null);
    } finally {
      setRecalling(false);
    }
  };

  const handleAddMemory = async (e) => {
    e.preventDefault();
    await api.post('/agents/memory', memForm);
    setAddOpen(false);
    setMemForm({
      memoryType: 'vendor_preference',
      scope: 'user',
      title: '',
      summary: '',
      vendorName: '',
      productName: '',
      confidence: 90,
    });
    loadAll();
  };

  const handleArchiveMemory = async (id) => {
    await api.delete(`/agents/memory/${id}`);
    loadAll();
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Agent Activity History & Persistent Business Memory</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Activity audit trail across procurement missions and saved organizational preferences.
          </p>
        </div>

        <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`rounded-lg px-3.5 py-1.5 ${
              tab === 'logs' ? 'bg-[#0B1120] text-white' : 'text-slate-600'
            }`}
          >
            Execution Logs ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('memory')}
            className={`rounded-lg px-3.5 py-1.5 ${
              tab === 'memory' ? 'bg-[#0B1120] text-white' : 'text-slate-600'
            }`}
          >
            Agent Memory ({memories.length})
          </button>
        </div>
      </div>

      {tab === 'logs' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Agent & Orchestrator Audit Trail</h3>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            >
              <option value="All">All Agents</option>
              <option value="master_orchestrator">Master Orchestrator</option>
              <option value="quotation_agent">Quotation Analysis Agent</option>
              <option value="performance_agent">Vendor Performance Agent</option>
              <option value="risk_agent">Risk Intelligence Agent</option>
              <option value="negotiation_agent">Negotiation Agent</option>
              <option value="execution_agent">Procurement Execution Agent</option>
              <option value="proactive_monitor">Proactive Monitor</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Mission</th>
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {new Date(l.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-semibold text-blue-700">{l.missionCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{l.agentName}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700">
                        {l.toolName ? formatToolLabel(l.toolName) : formatEventLabel(l.eventType)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{cleanLogMessage(l.message)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hindsight Health & Isolation Status Banner */}
          {memoryStatus && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${
                memoryStatus.available
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-amber-200 bg-amber-50/70 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {memoryStatus.available ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div>
                  <div className="font-bold">
                    {memoryStatus.available
                      ? `Hindsight Agent Memory Connected (API v${memoryStatus.apiVersion})`
                      : 'Hindsight Unavailable — Using Scoped MongoDB Fallback'}
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-90">{memoryStatus.message}</div>
                </div>
              </div>
              {memoryStatus.userBankId && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                  <Lock className="h-3 w-3 text-violet-600" /> Isolated Bank: {memoryStatus.userBankId}
                </span>
              )}
            </div>
          )}

          {/* Semantic / TEMPR Recall Query Bar */}
          <form onSubmit={handleRecallSearch} className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <Search className="ml-1 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="Test Hindsight Recall (e.g., What laptop brand or budget did I specify?)"
              className="flex-1 bg-transparent px-2 py-1 text-xs text-slate-800 outline-none"
            />
            <button
              type="submit"
              disabled={recalling || !recallQuery.trim()}
              className="rounded-xl bg-[#0B1120] px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              {recalling ? 'Recalling...' : 'Recall Memories'}
            </button>
            {recallResults && (
              <button
                type="button"
                onClick={() => {
                  setRecallResults(null);
                  setRecallQuery('');
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
              >
                Clear
              </button>
            )}
          </form>

          {recallResults && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 text-xs">
              <div className="mb-2 flex items-center justify-between font-bold text-violet-900">
                <span>
                  Recall Results ({recallResults.memories?.length || 0}) · Source:{' '}
                  {recallResults.retrievalStatus?.primarySource}
                </span>
                {recallResults.retrievalStatus?.warning && (
                  <span className="text-[11px] font-medium text-amber-700">
                    {recallResults.retrievalStatus.warning}
                  </span>
                )}
              </div>
              {recallResults.memories?.length ? (
                <div className="space-y-2">
                  {recallResults.memories.map((rm, idx) => (
                    <div key={idx} className="rounded-xl bg-white p-3 ring-1 ring-violet-100">
                      <div className="font-semibold text-slate-900">{rm.title}</div>
                      <div className="mt-0.5 text-slate-600">{rm.summary || rm.text}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-600">No matching memories found in your isolated memory bank.</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={memoryFilter}
              onChange={(e) => setMemoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="All">All Memory Types</option>
              <option value="vendor_preference">Vendor Preferences</option>
              <option value="product_requirement">Product Requirements</option>
              <option value="budget_constraint">Budget Constraints</option>
              <option value="procurement_decision">Procurement Decisions</option>
              <option value="approved_recommendation">Approved Recommendations</option>
              <option value="negotiation_outcome">Negotiation Outcomes</option>
              <option value="performance_insight">Performance Insights</option>
            </select>

            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Store Business Memory
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {memories.map((m) => (
              <div key={m._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Brain className="h-4.5 w-4.5 text-violet-600" />
                    <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                      {m.memoryType.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {m.scope === 'organization' ? 'Org Shared' : 'Personal Bank'}
                    </span>
                    {m.syncStatus && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          m.syncStatus === 'synced'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {m.syncStatus === 'synced' ? 'Hindsight Synced' : 'MongoDB Fallback'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleArchiveMemory(m._id)}
                    title="Delete from Hindsight & Archive"
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <h4 className="mt-2.5 text-sm font-bold text-slate-900">{m.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.summary}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
                  <span>
                    {m.vendorName || m.vendor?.companyName || 'User / Organization Context'} · Confidence {m.confidence}%
                  </span>
                  <span>{formatDate(m.updatedAt || m.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Store Persistent Business Memory"
        subtitle="Captured preferences and policies are retrieved by the Master Orchestrator during future missions."
      >
        <form onSubmit={handleAddMemory} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Memory Type</label>
              <select
                value={memForm.memoryType}
                onChange={(e) => setMemForm({ ...memForm, memoryType: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="vendor_preference">Vendor Preference</option>
                <option value="product_requirement">Product Requirement</option>
                <option value="budget_constraint">Budget Constraint</option>
                <option value="procurement_decision">Procurement Decision</option>
                <option value="approved_recommendation">Approved Recommendation</option>
                <option value="negotiation_outcome">Negotiation Outcome</option>
                <option value="performance_insight">Performance Insight</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Isolation Scope</label>
              <select
                value={memForm.scope}
                onChange={(e) => setMemForm({ ...memForm, scope: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="user">Personal (Private to My Bank)</option>
                <option value="organization">Organization Shared Policy</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Title *</label>
            <input
              required
              value={memForm.title}
              onChange={(e) => setMemForm({ ...memForm, title: e.target.value })}
              placeholder="e.g., Prefer ISO-certified electronics suppliers with 24m warranty"
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Vendor Name (Optional)</label>
              <input
                value={memForm.vendorName}
                onChange={(e) => setMemForm({ ...memForm, vendorName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Product / Category</label>
              <input
                value={memForm.productName}
                onChange={(e) => setMemForm({ ...memForm, productName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Business Rule / Insight Summary *</label>
            <textarea
              rows={3}
              required
              value={memForm.summary}
              onChange={(e) => setMemForm({ ...memForm, summary: e.target.value })}
              className="w-full rounded-xl border border-slate-200 p-3"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white">
              Save Memory
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AgentActivityHistoryPage;
