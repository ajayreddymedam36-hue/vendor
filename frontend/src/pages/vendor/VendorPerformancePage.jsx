import React, { useEffect, useState } from 'react';
import { TrendingUp, Award, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import api from '../../services/api';
import StatCard from '../../components/ui/StatCard';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

const VendorPerformancePage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/vendor/performance')
      .then((res) => setData(res.data.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Calculating Vendor Performance Agent analytics..." />;
  if (!data) return null;

  const { metrics, explanation, improvements, historySeries } = data;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-violet-600" />
          <h2 className="text-lg font-bold text-slate-900">Vendor Performance Analytics</h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">{explanation}</p>
      </div>

      {!metrics.hasSufficientData ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          Not enough completed deliveries yet to display historical performance charts. Fulfill your first orders to unlock Vendor Performance Agent insights.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard title="Performance Score" value={`${metrics.performanceScore}/100`} subtitle="Read-only verified score" icon={Award} accent="violet" />
            <StatCard title="On-Time Delivery" value={`${metrics.onTimeDeliveryRate}%`} subtitle="SLA adherence" icon={CheckCircle2} accent="emerald" />
            <StatCard title="Avg Delivery Time" value={`${metrics.avgDeliveryDays} days`} subtitle="Order to delivery" icon={Clock} accent="blue" />
            <StatCard title="Quality Rating" value={`${metrics.avgQualityRating}/100`} subtitle="Inspection average" icon={TrendingUp} accent="blue" />
            <StatCard title="Completion / Reject" value={`${metrics.completionRate}% / ${metrics.rejectionRate}%`} subtitle="Order fulfillment ratio" icon={AlertCircle} accent="amber" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Historical Quality & Reliability Trend</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[50, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="qualityScore" name="Quality Score" stroke="#2563EB" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="reliabilityScore" name="Reliability Score" stroke="#7C3AED" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Improvement Recommendations</h3>
              {improvements.length === 0 ? (
                <div className="rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
                  Excellent operational consistency! Maintain your current SLA and QA standards.
                </div>
              ) : (
                <ul className="space-y-2 text-xs text-slate-700">
                  {improvements.map((imp, idx) => (
                    <li key={idx} className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-200/70">
                      {imp}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default VendorPerformancePage;
