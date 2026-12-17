import React, { useEffect, useState, useCallback } from 'react';
import { BarChart3, Download, IndianRupee, TrendingUp, Truck, Award } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api from '../services/api';
import StatCard from '../components/ui/StatCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatCompactINR, formatINR } from '../utils/formatters';

const CAT_COLORS = ['#2563EB', '#7C3AED', '#0EA5E9', '#10B981', '#F59E0B'];
const RISK_COLORS = { Low: '#10B981', Medium: '#F59E0B', High: '#F97316', Critical: '#E11D48' };

const AnalyticsPage = () => {
  const [analytics, setAnalytics] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState('All');
  const [vendorId, setVendorId] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, vRes] = await Promise.all([
        api.get('/dashboard/analytics', {
          params: {
            category,
            vendorId,
            ...(startDate ? { startDate } : {}),
            ...(endDate ? { endDate } : {}),
          },
        }),
        api.get('/vendors'),
      ]);
      setAnalytics(aRes.data.data);
      setVendors(vRes.data.data || []);
    } finally {
      setLoading(false);
    }
  }, [category, vendorId, startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleDownloadCsv = async () => {
    setExporting(true);
    try {
      const res = await api.get('/dashboard/analytics/export', {
        params: {
          category,
          vendorId,
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
        },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'vendoriq-procurement-report.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const { summary, charts } = analytics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Procurement Business Intelligence & Reporting</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Filter spend, quality trends, on-time delivery, and risk distribution across dates, categories, and vendors.
          </p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'Preparing CSV...' : 'Download CSV Report'}
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="All">All Categories</option>
            <option value="Electronics">Electronics</option>
            <option value="Raw Materials">Raw Materials</option>
            <option value="Packaging">Packaging</option>
            <option value="Logistics">Logistics</option>
            <option value="Office Supplies">Office Supplies</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Vendor</label>
          <select
            value={vendorId}
            onChange={(e) => setVendorId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="All">All Vendors</option>
            {vendors.map((v) => (
              <option key={v._id} value={v._id}>
                {v.companyName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Procurement Spend"
          value={formatCompactINR(summary.totalSpending)}
          subtitle={`${summary.poCount} purchase order(s)`}
          icon={IndianRupee}
          accent="blue"
        />
        <StatCard
          title="Avg Vendor Performance"
          value={`${summary.avgVendorPerformance}/100`}
          subtitle={`Across ${summary.vendorCount} vendor(s)`}
          icon={Award}
          accent="violet"
        />
        <StatCard
          title="Total Estimated Savings"
          value={formatCompactINR(summary.totalEstimatedSavings)}
          subtitle="From multi-bid scoring"
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          title="On-Time Delivery"
          value={`${summary.onTimeDeliveryPercent}%`}
          subtitle="Historical SLA adherence"
          icon={Truck}
          accent="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Monthly Spending Trends (INR ₹)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlySpendingTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}K`} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Area type="monotone" dataKey="spending" name="Spending" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Vendor Quality & Reliability Trends</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.vendorQualityTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="avgQuality" name="Avg Quality" stroke="#2563EB" strokeWidth={2.5} />
                <Line type="monotone" dataKey="avgReliability" name="Avg Reliability" stroke="#7C3AED" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Category-Wise Procurement Spend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.categoryBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}K`} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Bar dataKey="value" name="Spend">
                  {charts.categoryBreakdown.map((entry, idx) => (
                    <Cell key={entry.name} fill={CAT_COLORS[idx % CAT_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Vendor Risk Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.riskDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={4}
                >
                  {charts.riskDistribution.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsPage;
