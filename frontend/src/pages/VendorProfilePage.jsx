import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  MapPin,
  FileCheck,
  AlertTriangle,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import api from '../services/api';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Badge from '../components/ui/Badge';
import { formatDate, formatINR, getRiskBadgeClasses, getStatusBadgeClasses } from '../utils/formatters';

const VendorProfilePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get(`/vendors/${id}`);
        setProfile(res.data.data);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) return <LoadingSpinner />;
  if (!profile) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Vendor not found.
      </div>
    );
  }

  const { vendor, quotations, purchaseOrders, riskAssessments, contracts, activityTimeline } = profile;
  const latestRisk = riskAssessments[0];

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/vendors')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Vendors
      </button>

      {/* Top Hero Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1120] text-white">
              <Building2 className="h-7 w-7 text-blue-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{vendor.companyName}</h2>
                <Badge className={getStatusBadgeClasses(vendor.status)}>{vendor.status}</Badge>
                {latestRisk && (
                  <Badge className={getRiskBadgeClasses(latestRisk.riskCategory)}>
                    Risk: {latestRisk.riskCategory} ({latestRisk.riskScore}/100)
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Contact: <strong>{vendor.vendorName}</strong> · Category: {vendor.businessCategory} · Terms: {vendor.paymentTerms}
              </p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" /> {vendor.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" /> {vendor.phone}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> {vendor.address}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 rounded-2xl bg-slate-50 p-3 text-center">
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-400">Composite</p>
              <p className="text-lg font-extrabold text-blue-600">{vendor.compositePerformance}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-400">Quality</p>
              <p className="text-lg font-bold text-slate-900">{vendor.qualityRating}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-400">Delivery</p>
              <p className="text-lg font-bold text-slate-900">{vendor.deliveryRating}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-400">Reliability</p>
              <p className="text-lg font-bold text-slate-900">{vendor.reliabilityRating}</p>
            </div>
          </div>
        </div>

        {/* Compliance & Products */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400">Products Supplied</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(vendor.productsSupplied || []).map((p) => (
                <span key={p} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  {p}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-400">Compliance & Contract</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
              {vendor.documentsComplete ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <FileCheck className="h-4 w-4" /> All Compliance Documents Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <AlertTriangle className="h-4 w-4" /> Missing: {vendor.missingDocuments?.join(', ')}
                </span>
              )}
              <span className="text-slate-500">Contract Expires: {formatDate(vendor.contractExpiry)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Risk Explanation Banner if elevated */}
      {latestRisk && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4.5 w-4.5 text-violet-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Latest Risk Intelligence ({latestRisk.riskCategory} · {latestRisk.riskScore}/100)
              {latestRisk.isPreliminary && (
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Preliminary Assessment
                </span>
              )}
            </h3>
          </div>
          <p className="mt-2 text-xs text-slate-600">{latestRisk.explanation}</p>
          <p className="mt-2 text-xs font-semibold text-blue-700">
            Recommended Action: {latestRisk.recommendedAction}
          </p>
        </div>
      )}

      {/* Quotations, POs, and Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Quotations & POs */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Quotations ({quotations.length})</h3>
            {quotations.length === 0 ? (
              <p className="text-xs text-slate-500">No quotations submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {quotations.map((q) => (
                  <div key={q._id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{q.productName}</p>
                      <p className="text-[11px] text-slate-500">
                        {q.quotationNumber} · Qty {q.quantity} · {q.deliveryDays}d delivery
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{formatINR(q.unitPrice)}/unit</p>
                      <Badge className={getStatusBadgeClasses(q.status)}>{q.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Purchase Orders ({purchaseOrders.length})</h3>
            {purchaseOrders.length === 0 ? (
              <p className="text-xs text-slate-500">No purchase orders placed yet.</p>
            ) : (
              <div className="space-y-2.5">
                {purchaseOrders.map((po) => (
                  <div key={po._id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{po.poNumber}</p>
                      <p className="text-[11px] text-slate-500">
                        {po.items.map((i) => i.productName).join(', ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{formatINR(po.totalValue)}</p>
                      <Badge className={getStatusBadgeClasses(po.status)}>{po.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Activity Timeline & Contracts */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Vendor Activity Timeline</h3>
            </div>
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {activityTimeline.map((item, idx) => (
                <div key={idx} className="relative border-l-2 border-slate-200 pl-4 pb-2">
                  <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-blue-600" />
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-800">{item.title}</span>
                    <span className="text-slate-400">{formatDate(item.date)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {contracts.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Contracts ({contracts.length})</h3>
              <div className="space-y-2">
                {contracts.map((c) => (
                  <div key={c._id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{c.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {c.contractNumber} · Ends {formatDate(c.endDate)}
                      </p>
                    </div>
                    <Badge className={getStatusBadgeClasses(c.status)}>{c.status}</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VendorProfilePage;
