import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Bell,
  Check,
  Info,
} from 'lucide-react';
import api from '../services/api';
import Badge from '../components/ui/Badge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDate, getRiskBadgeClasses } from '../utils/formatters';

const RiskIntelligencePage = () => {
  const navigate = useNavigate();
  const [risks, setRisks] = useState([]);
  const [summary, setSummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState('');
  const [alertFilter, setAlertFilter] = useState('All');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, aRes] = await Promise.all([api.get('/risks'), api.get('/alerts')]);
      setRisks(rRes.data.data || []);
      setSummary(rRes.data.summary || null);
      setAlerts(aRes.data.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunScan = async () => {
    setScanning(true);
    setScanMsg('');
    try {
      const res = await api.post('/risks/scan');
      setScanMsg(res.data.message);
      await loadAll();
    } finally {
      setScanning(false);
    }
  };

  const handleResolveAlert = async (id) => {
    await api.patch(`/alerts/${id}/resolve`);
    await loadAll();
  };

  const handleMarkRead = async (id) => {
    await api.patch(`/alerts/${id}/read`);
    await loadAll();
  };

  if (loading) return <LoadingSpinner />;

  const filteredAlerts =
    alertFilter === 'All' ? alerts : alerts.filter((a) => a.category === alertFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-600" />
            <h2 className="text-lg font-bold text-slate-900">AI Risk Early-Warning & Smart Alerts</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Monitors delivery delays, quality complaints, price spikes (&gt;10%), expiring contracts, and missing documents from historical records.
          </p>
        </div>
        <button
          type="button"
          disabled={scanning}
          onClick={handleRunScan}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Scanning Historical Data...' : 'Run Live Risk Scan'}
        </button>
      </div>

      {scanMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {scanMsg}
        </div>
      )}

      {/* Risk Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-rose-700">Critical Risk</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-900">{summary.critical}</p>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-orange-700">High Risk</p>
            <p className="mt-1 text-2xl font-extrabold text-orange-900">{summary.high}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-amber-700">Medium Risk</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900">{summary.medium}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-emerald-700">Low Risk</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900">{summary.low}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Preliminary</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{summary.preliminaryCount}</p>
          </div>
        </div>
      )}

      {/* Vendor Risk Assessments */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {risks.map((r) => (
          <div key={r._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <button
                  type="button"
                  onClick={() => navigate(`/vendors/${r.vendor?._id}`)}
                  className="text-left text-base font-bold text-slate-900 hover:text-blue-600"
                >
                  {r.vendor?.companyName || 'Vendor'}
                </button>
                <p className="text-[11px] text-slate-500">
                  {r.vendor?.businessCategory} · {r.historyCount} performance records evaluated
                </p>
              </div>
              <div className="flex items-center gap-2">
                {r.isPreliminary && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                    <Info className="h-3 w-3" /> Preliminary Assessment
                  </span>
                )}
                <Badge className={getRiskBadgeClasses(r.riskCategory)}>
                  {r.riskCategory.toUpperCase()} ({r.riskScore}/100)
                </Badge>
              </div>
            </div>

            {r.indicators && r.indicators.length > 0 ? (
              <div className="mt-3 space-y-1.5">
                {r.indicators.map((ind, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span className="text-slate-700">
                        <strong>{ind.type}:</strong> {ind.description}
                      </span>
                    </div>
                    {ind.metricValue && (
                      <span className="shrink-0 rounded bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {ind.metricValue}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> No active risk anomalies detected.
              </p>
            )}

            <p className="mt-3 text-xs font-semibold text-blue-700">
              AI Recommendation: <span className="font-normal text-slate-700">{r.recommendedAction}</span>
            </p>
          </div>
        ))}
      </div>

      {/* Smart Alerts Management Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4.5 w-4.5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">Smart Procurement Alerts ({filteredAlerts.length})</h3>
          </div>
          <select
            value={alertFilter}
            onChange={(e) => setAlertFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none"
          >
            <option value="All">All Categories</option>
            <option value="High Risk">High Risk</option>
            <option value="Delivery Delay">Delivery Delay</option>
            <option value="Price Spike">Price Spike</option>
            <option value="Contract Expiry">Contract Expiry</option>
            <option value="Missing Document">Missing Document</option>
            <option value="Pending Quotation">Pending Quotation</option>
            <option value="PO Delay">PO Delay</option>
          </select>
        </div>

        <div className="space-y-2.5">
          {filteredAlerts.map((a) => (
            <div
              key={a._id}
              className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-3.5 text-xs ${
                a.isResolved
                  ? 'border-slate-100 bg-slate-50/50 opacity-70'
                  : a.isRead
                    ? 'border-slate-200 bg-white'
                    : 'border-blue-200 bg-blue-50/30'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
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
                  <span className="text-[11px] text-slate-400">· {formatDate(a.alertDate)}</span>
                </div>
                <p className="mt-1 text-slate-600">{a.description}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-blue-700">Action: {a.recommendedAction}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!a.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(a._id)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Mark Read
                  </button>
                )}
                {!a.isResolved ? (
                  <button
                    type="button"
                    onClick={() => handleResolveAlert(a._id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Resolve
                  </button>
                ) : (
                  <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    Resolved
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RiskIntelligencePage;
