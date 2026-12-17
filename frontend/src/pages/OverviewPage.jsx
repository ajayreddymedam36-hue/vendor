import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  FileText,
  IndianRupee,
  TrendingDown,
  ShieldAlert,
  ArrowUpRight,
  Clock,
  CalendarClock,
  Award,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api from '../services/api';
import StatCard from '../components/ui/StatCard';
import DemoBanner from '../components/ui/DemoBanner';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Badge from '../components/ui/Badge';
import { formatCompactINR, formatINR, formatDate, getRiskBadgeClasses } from '../utils/formatters';

const PIE_COLORS = ['#2563EB', '#7C3AED', '#0EA5E9', '#F59E0B'];

const OverviewPage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/dashboard/overview');
        setData(res.data.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load dashboard overview.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <LoadingSpinner />;
  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
    );
  }

  const { kpis, charts, sections, isDemoMode, companyName } = data;

  return (
    <div className="space-y-6">
      {isDemoMode && <DemoBanner company={companyName} />}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          title="Total Vendors"
          value={kpis.totalVendors}
          subtitle="Registered suppliers"
          icon={Building2}
          accent="navy"
          delay={0}
        />
        <StatCard
          title="Active Vendors"
          value={kpis.activeVendors}
          subtitle="Approved & compliant"
          icon={CheckCircle2}
          accent="emerald"
          delay={0.04}
        />
        <StatCard
          title="Pending Quotations"
          value={kpis.pendingQuotations}
          subtitle="Awaiting AI review"
          icon={FileText}
          accent="blue"
          delay={0.08}
        />
        <StatCard
          title="Total Purchase Value"
          value={formatCompactINR(kpis.totalPurchaseValue)}
          subtitle={formatINR(kpis.totalPurchaseValue)}
          icon={IndianRupee}
          accent="violet"
          delay={0.12}
        />
        <StatCard
          title="Potential Cost Savings"
          value={formatCompactINR(kpis.potentialCostSavings)}
          subtitle="Via VendorIQ optimization"
          icon={TrendingDown}
          accent="emerald"
          trend="Verified"
          delay={0.16}
        />
        <StatCard
          title="High-Risk Vendors"
          value={kpis.highRiskVendors}
          subtitle="Requires attention"
          icon={ShieldAlert}
          accent="rose"
          delay={0.2}
        />
      </div>

      {/* Row 1 Charts: Vendor Performance Comparison & Monthly Procurement Expenditure */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Vendor Performance Comparison</h3>
              <p className="text-xs text-slate-500">Quality, Delivery & Reliability scores (0–100)</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/vendors')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View All →
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.vendorPerformanceComparison} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="quality" name="Quality" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delivery" name="Delivery" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reliability" name="Reliability" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monthly Procurement Expenditure</h3>
              <p className="text-xs text-slate-500">Actual PO spend over time (INR ₹)</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/analytics')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Deep Analytics →
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyProcurementExpenditure} margin={{ top: 5, right: 10, left: 5, bottom: 5 }}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}K`} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Area
                  type="monotone"
                  dataKey="expenditure"
                  name="Expenditure"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  fill="url(#spendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2 Charts: Delivery Performance, Quality Distribution, Savings Over Time */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Vendor Delivery Performance</h3>
          <p className="mb-4 text-xs text-slate-500">On-time delivery percentage (%)</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.vendorDeliveryPerformance} layout="vertical" margin={{ left: 10, right: 15 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={85} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => `${v}%`} />
                <Bar dataKey="onTimePct" name="On-Time %" fill="#0EA5E9" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Quality Score Distribution</h3>
          <p className="mb-4 text-xs text-slate-500">Vendor tiers by verified quality rating</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.qualityScoreDistribution}
                  dataKey="count"
                  nameKey="bucket"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {charts.qualityScoreDistribution.map((entry, idx) => (
                    <Cell key={entry.bucket} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Procurement Savings Over Time</h3>
          <p className="mb-4 text-xs text-slate-500">Estimated optimization & negotiation savings</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.procurementSavingsOverTime} margin={{ left: 0, right: 10 }}>
                <defs>
                  <linearGradient id="savGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#7C3AED" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}K`} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Area
                  type="monotone"
                  dataKey="savings"
                  name="Est. Savings"
                  stroke="#7C3AED"
                  strokeWidth={2.5}
                  fill="url(#savGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Intelligence Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
        {/* Recommended Vendors */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4.5 w-4.5 text-violet-600" />
              <h3 className="text-sm font-bold text-slate-900">AI Recommended Vendors</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/recommendations')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              Details <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5">
            {sections.recommendedVendors.map((rv) => (
              <div
                key={rv.groupName}
                onClick={() => navigate(`/vendors/${rv.vendorId}`)}
                className="cursor-pointer rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-blue-200 hover:bg-blue-50/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-bold text-slate-900">{rv.vendorName}</p>
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    {rv.finalScore}/100
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">For: {rv.productName}</p>
                <div className="mt-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700">{formatINR(rv.unitPrice)}/unit</span>
                  {rv.savingsVsHighest > 0 && (
                    <span className="font-semibold text-emerald-600">
                      Saves {formatINR(rv.savingsVsHighest)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* High-Risk Vendor Notifications */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4.5 w-4.5 text-rose-600" />
              <h3 className="text-sm font-bold text-slate-900">High-Risk Notifications</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/risk')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              Risk Hub <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5">
            {sections.highRiskNotifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No unresolved high-risk alerts.</p>
            ) : (
              sections.highRiskNotifications.map((n) => (
                <div key={n._id} className="rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge className={getRiskBadgeClasses(n.severity === 'critical' ? 'Critical' : 'High')}>
                      {n.severity.toUpperCase()}
                    </Badge>
                    <span className="text-[10px] text-slate-400">{formatDate(n.alertDate)}</span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-slate-900">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.description}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pending Approvals, Upcoming Renewals & Recent Activity */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4.5 w-4.5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Pending Approvals</h3>
              </div>
              <button
                type="button"
                onClick={() => navigate('/purchase-orders')}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Review
              </button>
            </div>
            <div className="space-y-2">
              {sections.pendingApprovals.slice(0, 4).map((pa) => (
                <div key={pa.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">{pa.title}</p>
                    <p className="text-[10px] text-slate-500">{pa.type}</p>
                  </div>
                  <span className="ml-2 shrink-0 font-bold text-slate-900">{formatINR(pa.amount)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <CalendarClock className="h-4.5 w-4.5 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">Upcoming Contract Renewals</h3>
            </div>
            <div className="space-y-2">
              {sections.upcomingContractRenewals.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl bg-amber-50/50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">{c.vendorName}</p>
                    <p className="text-[10px] text-slate-500">
                      {c.contractNumber} · Ends {formatDate(c.endDate)}
                    </p>
                  </div>
                  <span className="ml-2 shrink-0 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activities Strip */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="h-4.5 w-4.5 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">Recent Procurement Activities</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sections.recentActivities.map((act) => (
            <div key={act.id} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <span className="mt-0.5 rounded-lg bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                {act.type}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">{act.title}</p>
                <p className="truncate text-[11px] text-slate-500">{act.subtitle}</p>
                <p className="mt-1 text-[10px] text-slate-400">{formatDate(act.date)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default OverviewPage;
