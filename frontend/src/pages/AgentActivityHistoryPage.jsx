import React, { useEffect, useState, useCallback } from 'react';
import { History, Brain, Plus, Trash2 } from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDate } from '../utils/formatters';
import { formatToolLabel, formatEventLabel, cleanLogMessage } from '../utils/agentLabels';

const AgentActivityHistoryPage = () => {
  const [tab, setTab] = useState('logs'); // 'logs' | 'memory'
  const [logs, setLogs] = useState([]);
  const [memories, setMemories] = useState([]);
  const [agentFilter, setAgentFilter] = useState('All');
  const [memoryFilter, setMemoryFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [memForm, setMemForm] = useState({
    memoryType: 'vendor_preference',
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
    } finally {
      setLoading(false);
    }
  }, [agentFilter, memoryFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddMemory = async (e) => {
    e.preventDefault();
    await api.post('/agents/memory', memForm);
    setAddOpen(false);
    setMemForm({
      memoryType: 'vendor_preference',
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={memoryFilter}
              onChange={(e) => setMemoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="All">All Memory Types</option>
              <option value="vendor_preference">Vendor Preferences</option>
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
                  <div className="flex items-center gap-2">
                    <Brain className="h-4.5 w-4.5 text-violet-600" />
                    <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                      {m.memoryType.replace('_', ' ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleArchiveMemory(m._id)}
                    title="Archive Memory"
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <h4 className="mt-2.5 text-sm font-bold text-slate-900">{m.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.summary}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
                  <span>
                    {m.vendorName || m.vendor?.companyName || 'Organization Policy'} · Confidence {m.confidence}%
                  </span>
                  <span>{formatDate(m.createdAt)}</span>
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
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Memory Type</label>
            <select
              value={memForm.memoryType}
              onChange={(e) => setMemForm({ ...memForm, memoryType: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              <option value="vendor_preference">Vendor Preference</option>
              <option value="procurement_decision">Procurement Decision</option>
              <option value="approved_recommendation">Approved Recommendation</option>
              <option value="negotiation_outcome">Negotiation Outcome</option>
              <option value="performance_insight">Performance Insight</option>
            </select>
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
