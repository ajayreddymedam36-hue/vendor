import React, { useState, useEffect } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  MessageSquareText,
  Copy,
  Save,
  CheckCircle2,
  MailCheck,
  ShieldCheck,
  Brain,
  AlertTriangle,
} from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import { formatINR, formatDate } from '../utils/formatters';

const EXAMPLE_PROMPTS = [
  'I prefer Dell laptops with a two-year warranty.',
  'Find laptops for my company.',
  'I selected ABC Technologies because their quotation was better.',
  'Which vendor did I select previously and why?',
  'My budget has increased from ₹50,000 to ₹65,000.',
  'Which is our best-performing vendor?',
  'Compare the latest three quotations.',
  'Which vendors have high delivery delays?',
  'Show vendors whose contracts expire soon.',
];

const AssistantPage = () => {
  const [tab, setTab] = useState('copilot'); // 'copilot' | 'negotiation'
  const [aiStatus, setAiStatus] = useState(null);

  // Copilot state
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hello! I am VendorIQ Intelligence. Ask me anything about NexaTech Manufacturing vendors, quotation comparisons, delivery delays, contract expirations, or cost savings. Every answer is calculated directly from your live MongoDB records.',
      evidence: [],
      suggestedActions: ['Which is our best-performing vendor?', 'Show vendors whose contracts expire soon.'],
      mode: 'deterministic-grounded',
    },
  ]);
  const [asking, setAsking] = useState(false);

  // Negotiation Assistant state
  const [vendors, setVendors] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [negHistory, setNegHistory] = useState([]);
  const [negVendorId, setNegVendorId] = useState('');
  const [negQuoteId, setNegQuoteId] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [previousPrice, setPreviousPrice] = useState('');
  const [tone, setTone] = useState('Collaborative');
  const [draftMessage, setDraftMessage] = useState('');
  const [draftMeta, setDraftMeta] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [negFeedback, setNegFeedback] = useState('');

  useEffect(() => {
    const loadInit = async () => {
      try {
        const [statusRes, vRes, qRes, hRes] = await Promise.all([
          api.get('/ai/status'),
          api.get('/vendors'),
          api.get('/quotations'),
          api.get('/ai/negotiate/history'),
        ]);
        setAiStatus(statusRes.data.data);
        setVendors(vRes.data.data || []);
        setQuotations(qRes.data.data || []);
        setNegHistory(hRes.data.data || []);
        if (vRes.data.data?.length) {
          setNegVendorId(vRes.data.data[0]._id);
        }
      } catch {
        // silent
      }
    };
    loadInit();
  }, []);

  const handleAsk = async (promptText = question) => {
    const q = promptText.trim();
    if (!q || asking) return;
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setAsking(true);
    try {
      const res = await api.post('/ai/assistant', { question: q });
      const d = res.data.data;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: d.answer,
          evidence: d.evidence || [],
          suggestedActions: d.suggestedActions || [],
          recalledMemories: d.recalledMemories || [],
          retainedMemories: d.retainedMemories || [],
          memoryStatus: d.memoryStatus || null,
          mode: d.mode,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.response?.data?.message || 'Unable to process query right now.',
          evidence: [],
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const vendorQuotes = quotations.filter((q) => String(q.vendor?._id || q.vendor) === String(negVendorId));

  const handleSelectQuote = (qid) => {
    setNegQuoteId(qid);
    const q = quotations.find((x) => x._id === qid);
    if (q) {
      setCurrentPrice(q.unitPrice);
      setTargetPrice(Math.round(q.unitPrice * 0.92));
    }
  };

  const handleGenerateDraft = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setNegFeedback('');
    try {
      const res = await api.post('/ai/negotiate/draft', {
        vendorId: negVendorId,
        quotationId: negQuoteId || null,
        currentPrice: currentPrice ? Number(currentPrice) : undefined,
        targetPrice: targetPrice ? Number(targetPrice) : undefined,
        previousPrice: previousPrice ? Number(previousPrice) : undefined,
        tone,
      });
      const d = res.data.data;
      setDraftMeta(d);
      setDraftMessage(d.generatedMessage);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(draftMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveNegotiation = async (confirmedByUser = false) => {
    if (!draftMeta) return;
    await api.post('/ai/negotiate/save', {
      vendorId: negVendorId,
      quotationId: negQuoteId || null,
      productName: draftMeta.productName,
      currentPrice: draftMeta.currentPrice,
      targetPrice: draftMeta.targetPrice,
      previousPrice: draftMeta.previousPrice,
      tone,
      generatedMessage: draftMeta.generatedMessage,
      finalMessage: draftMessage,
      confirmedByUser,
    });
    setConfirmSendOpen(false);
    setNegFeedback(
      confirmedByUser
        ? 'Confirmed by user and logged as Sent in Negotiation History.'
        : 'Negotiation draft saved to MongoDB history.'
    );
    const hRes = await api.get('/ai/negotiate/history');
    setNegHistory(hRes.data.data || []);
  };

  return (
    <div className="space-y-5">
      {/* Header + Mode Pill + Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">VendorIQ Intelligence & Negotiation Studio</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {aiStatus?.note || 'Grounded natural language procurement agent with human-approved supplier negotiation.'}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('copilot')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'copilot' ? 'bg-[#0B1120] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI Procurement Copilot
          </button>
          <button
            type="button"
            onClick={() => setTab('negotiation')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'negotiation' ? 'bg-[#0B1120] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI Negotiation Assistant
          </button>
        </div>
      </div>

      {tab === 'copilot' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Chat Column */}
          <div className="flex h-[620px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-violet-600" /> VendorIQ Intelligence Agent
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {aiStatus?.memoryStatus && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      aiStatus.memoryStatus.available
                        ? 'bg-violet-50 text-violet-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    <Brain className="h-3.5 w-3.5" />
                    {aiStatus.memoryStatus.available ? 'Hindsight Memory Active' : 'Memory: MongoDB Fallback'}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" /> Grounded in MongoDB
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="whitespace-pre-line">{m.text}</div>
                    {m.recalledMemories && m.recalledMemories.length > 0 && (
                      <div className="mt-2.5 rounded-xl border border-violet-200/80 bg-violet-50/70 px-3 py-2 text-[11px] text-violet-900">
                        <div className="mb-1 flex items-center gap-1.5 font-semibold text-violet-800">
                          <Brain className="h-3.5 w-3.5" />
                          Recalled Context ({m.memoryStatus?.primarySource === 'hindsight' ? 'Hindsight' : 'MongoDB Fallback'})
                        </div>
                        <ul className="space-y-0.5 text-violet-800">
                          {m.recalledMemories.slice(0, 3).map((rm, rIdx) => (
                            <li key={rIdx}>• {rm.title || rm.summary}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {m.retainedMemories && m.retainedMemories.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.retainedMemories.map((ret, retIdx) => (
                          <span
                            key={retIdx}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              ret.hindsightSynced
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                            }`}
                          >
                            {ret.hindsightSynced ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {ret.hindsightSynced ? `Retained to Hindsight: ${ret.title}` : `Saved to Fallback Only: ${ret.title}`}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.evidence && m.evidence.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2">
                        {m.evidence.map((ev, idx) => (
                          <span
                            key={idx}
                            className="rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200"
                          >
                            <strong>{ev.label}:</strong> {ev.value}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.suggestedActions && m.suggestedActions.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {m.suggestedActions.map((act, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleAsk(act)}
                            className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            {act}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {asking && (
                <div className="flex justify-start">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
                    Querying MongoDB records & computing deterministic metrics...
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="flex items-center gap-2 border-t border-slate-100 p-4"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask VendorIQ Intelligence (e.g., Which vendor should I select for 100 laptops?)"
                className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" /> Ask
              </button>
            </form>
          </div>

          {/* Example Questions Sidebar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Try Sample Procurement Queries</h3>
            <p className="mt-1 text-xs text-slate-500">
              Click any question below to run live database retrieval and deterministic analysis:
            </p>
            <div className="mt-4 space-y-2">
              {EXAMPLE_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleAsk(p)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* AI Negotiation Assistant Tab */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <MessageSquareText className="h-5 w-5 text-violet-600" />
              <h3 className="text-base font-bold text-slate-900">Negotiation Message Generator</h3>
            </div>
            <form onSubmit={handleGenerateDraft} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Vendor *</label>
                <select
                  required
                  value={negVendorId}
                  onChange={(e) => {
                    setNegVendorId(e.target.value);
                    setNegQuoteId('');
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  {vendors.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.companyName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Current Quotation (Optional)</label>
                <select
                  value={negQuoteId}
                  onChange={(e) => handleSelectQuote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="">Select quotation to auto-fill...</option>
                  {vendorQuotes.map((q) => (
                    <option key={q._id} value={q._id}>
                      {q.quotationNumber} · {q.productName} ({formatINR(q.unitPrice)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Current Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={currentPrice}
                    onChange={(e) => setCurrentPrice(e.target.value)}
                    placeholder="45000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Target Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={targetPrice}
                    onChange={(e) => setTargetPrice(e.target.value)}
                    placeholder="42500"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Prev. Price (₹)</label>
                  <input
                    type="number"
                    value={previousPrice}
                    onChange={(e) => setPreviousPrice(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Negotiation Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="Collaborative">Collaborative</option>
                  <option value="Firm & Data-Driven">Firm & Data-Driven</option>
                  <option value="Long-Term Partnership">Long-Term Partnership</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 py-2.5 font-semibold text-white"
              >
                <Sparkles className="h-4 w-4" />
                {generating ? 'Drafting Message...' : 'Generate Negotiation Message'}
              </button>
            </form>

            {draftMessage && (
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-xs">
                <label className="block font-bold text-slate-800">Editable Negotiation Draft</label>
                <textarea
                  rows={9}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed outline-none focus:border-blue-600"
                />
                {negFeedback && (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 font-semibold text-emerald-700">{negFeedback}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveNegotiation(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSendOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700"
                  >
                    <MailCheck className="h-3.5 w-3.5" /> Confirm & Mark Sent
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Saved Negotiation History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="mb-3 text-base font-bold text-slate-900">Negotiation History ({negHistory.length})</h3>
            <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
              {negHistory.map((h) => (
                <div key={h._id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{h.vendor?.companyName || 'Vendor'}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        h.confirmedByUser ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {h.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {h.productName} · Current {formatINR(h.currentPrice)} → Target {formatINR(h.targetPrice)} ·{' '}
                    {formatDate(h.createdAt)}
                  </p>
                  <p className="mt-2 line-clamp-3 whitespace-pre-line text-slate-700">{h.finalMessage}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Explicit User Confirmation Modal before Sending */}
      <Modal
        open={confirmSendOpen}
        onClose={() => setConfirmSendOpen(false)}
        title="Confirm Vendor Communication"
        maxWidth="max-w-md"
      >
        <p className="text-xs leading-relaxed text-slate-600">
          VendorIQ never sends vendor emails automatically. Please confirm you have reviewed the message to{' '}
          <strong>{draftMeta?.vendor?.companyName}</strong> ({draftMeta?.vendor?.email}) and approve logging it as sent.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmSendOpen(false)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSaveNegotiation(true)}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Confirm & Log as Sent
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default AssistantPage;
