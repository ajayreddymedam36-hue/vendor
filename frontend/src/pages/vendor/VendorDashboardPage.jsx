import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Inbox,
  CheckCircle2,
  Cog,
  Truck,
  PackageCheck,
  XCircle,
  IndianRupee,
  Bell,
  Award,
  Eye,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api from '../../services/api';
import StatCard from '../../components/ui/StatCard';
import DemoBanner from '../../components/ui/DemoBanner';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import Badge from '../../components/ui/Badge';
import { formatCompactINR, formatINR, formatDate, getStatusBadgeClasses } from '../../utils/formatters';

const COLORS = ['#2563EB', '#7C3AED', '#0EA5E9', '#10B981', '#F59E0B', '#E11D48', '#64748B'];

const VendorDashboardPage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/vendor/dashboard');
        setData(res.data.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load Vendor Dashboard.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <LoadingSpinner label="Loading Vendor Portal metrics..." />;
  if (error) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-700">{error}</div>;

  const { vendor, kpis, statusOverview, recentOrders, monthlyAnalytics, statusDistribution, notifications, performance } =
    data;

  return (
    <div className="space-y-6">
      {vendor.isDemoData && <DemoBanner company={`${vendor.companyName} (Demo Supplier)`} />}

      {/* 8 Dashboard KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Orders" value={kpis.totalOrders} subtitle="All assigned POs" icon={ClipboardList} accent="navy" />
        <StatCard title="New Orders" value={kpis.newOrders} subtitle="Awaiting acceptance" icon={Inbox} accent="blue" />
        <StatCard title="Accepted Orders" value={kpis.acceptedOrders} subtitle="Ready to process" icon={CheckCircle2} accent="emerald" />
        <StatCard title="Orders Processing" value={kpis.processingOrders} subtitle="In preparation" icon={Cog} accent="violet" />
        <StatCard title="Orders in Transit" value={kpis.inTransitOrders} subtitle="Dispatched & shipping" icon={Truck} accent="blue" />
        <StatCard title="Delivered Orders" value={kpis.deliveredOrders} subtitle="Fulfilled orders" icon={PackageCheck} accent="emerald" />
        <StatCard title="Cancelled / Rejected" value={kpis.cancelledOrders} subtitle="Closed orders" icon={XCircle} accent="rose" />
        <StatCard
          title="Total Order Value"
          value={formatCompactINR(kpis.totalOrderValue)}
          subtitle={formatINR(kpis.totalOrderValue)}
          icon={IndianRupee}
          accent="violet"
        />
      </div>

      {/* A. Order Status Overview Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Order Status Overview</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {statusOverview.map((s) => (
            <div key={s.status} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center">
              <p className="text-[11px] font-semibold text-slate-500">{s.status}</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">{s.count}</p>
            </div>
          ))}
        </div>
      </div>

      {/* C. Monthly Order Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-1 text-sm font-bold text-slate-900">Monthly Orders & Delivered vs Pending</h3>
          <p className="mb-4 text-xs text-slate-500">Orders received per month by fulfillment status</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyAnalytics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="ordersCount" name="Total Orders" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delivered" name="Delivered" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending/Active" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-1 text-sm font-bold text-slate-900">Monthly Revenue (INR ₹)</h3>
            <p className="mb-3 text-xs text-slate-500">Order value trend</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `₹${Math.round(v / 100000)}L`} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Area type="monotone" dataKey="revenue" name="Order Value" stroke="#7C3AED" fill="#EDE9FE" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-1 text-sm font-bold text-slate-900">Status Distribution</h3>
            <p className="mb-3 text-xs text-slate-500">Breakdown across states</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusDistribution} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={38} outerRadius={64}>
                    {statusDistribution.map((entry, idx) => (
                      <Cell key={entry.status} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* B. Recent Orders + D. Notifications + E. Business Performance */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Purchase Orders</h3>
            <button
              type="button"
              onClick={() => navigate('/vendor/orders')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View All Orders →
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No orders received yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Order ID</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5">Qty</th>
                    <th className="px-3 py-2.5">Order Date</th>
                    <th className="px-3 py-2.5">Expected</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map((o) => (
                    <tr key={o._id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 font-bold text-slate-900">{o.poNumber}</td>
                      <td className="px-3 py-2.5">{o.items?.[0]?.productName}</td>
                      <td className="px-3 py-2.5">{o.items?.[0]?.quantity}</td>
                      <td className="px-3 py-2.5 text-slate-500">{formatDate(o.createdAt)}</td>
                      <td className="px-3 py-2.5 text-slate-500">{formatDate(o.expectedDeliveryDate)}</td>
                      <td className="px-3 py-2.5 font-semibold">{formatINR(o.totalValue)}</td>
                      <td className="px-3 py-2.5">
                        <Badge className={getStatusBadgeClasses(o.status)}>{o.status}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/vendor/orders/${o._id}`)}
                          className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* E. Business Performance */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-4.5 w-4.5 text-violet-600" />
                <h3 className="text-sm font-bold text-slate-900">Business Performance</h3>
              </div>
              <button
                type="button"
                onClick={() => navigate('/vendor/performance')}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Analytics
              </button>
            </div>
            {!performance.hasSufficientData ? (
              <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                Insufficient fulfilled order history yet to compute verified performance metrics.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-blue-50/70 p-3">
                  <p className="text-[10px] font-semibold uppercase text-blue-700">Performance Score</p>
                  <p className="mt-1 text-xl font-extrabold text-blue-900">{performance.performanceScore}/100</p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-3">
                  <p className="text-[10px] font-semibold uppercase text-emerald-700">On-Time Rate</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-900">{performance.onTimeDeliveryRate}%</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-500">Fulfilled Orders</p>
                  <p className="mt-0.5 font-bold text-slate-900">{performance.fulfilledOrders}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-500">Avg Delivery / Quality</p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {performance.avgDeliveryDays}d · {performance.avgQualityRating}/100
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* D. Notifications */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4.5 w-4.5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Recent Notifications</h3>
              </div>
              <button
                type="button"
                onClick={() => navigate('/vendor/notifications')}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                All
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">No notifications yet.</p>
            ) : (
              <div className="space-y-2">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n._id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{n.title}</span>
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VendorDashboardPage;
