import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  RotateCcw,
  Eye,
  Send,
  FileCheck2,
} from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDate, formatINR } from '../utils/formatters';

const acctBadge = {
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  SUSPENDED: 'bg-slate-200 text-slate-800',
};

const AdminVendorManagementPage = () => {
  const [vendors, setVendors] = useState([]);
  const [summary, setSummary] = useState(null);
  const [filterStatus, setFilterStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  // Detail Modal
  const [detailData, setDetailData] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Reject Modal
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  // Direct Message
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const loadVendors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/vendors', {
        params: { accountStatus: filterStatus, search },
      });
      setVendors(res.data.data || []);
      setSummary(res.data.summary || null);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, search]);

  useEffect(() => {
    const t = setTimeout(loadVendors, 200);
    return () => clearTimeout(t);
  }, [loadVendors]);

  const openDetails = async (id) => {
    const res = await api.get(`/admin/vendors/${id}`);
    setDetailData(res.data.data);
    setDetailOpen(true);
  };

  const handleApprove = async (id) => {
    const res = await api.patch(`/admin/vendors/${id}/approve`);
    setFeedback(res.data.message);
    setDetailOpen(false);
    loadVendors();
  };

  const handleReject = async (e) => {
    e.preventDefault();
    const res = await api.patch(`/admin/vendors/${rejectTarget._id}/reject`, { reason: rejectReason });
    setFeedback(res.data.message);
    setRejectTarget(null);
    setRejectReason('');
    setDetailOpen(false);
    loadVendors();
  };

  const handleSuspend = async (id) => {
    const res = await api.patch(`/admin/vendors/${id}/suspend`, { reason: 'Suspended by Admin review' });
    setFeedback(res.data.message);
    loadVendors();
  };

  const handleReactivate = async (id) => {
    const res = await api.patch(`/admin/vendors/${id}/reactivate`);
    setFeedback(res.data.message);
    loadVendors();
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!detailData?.vendor?._id) return;
    const res = await api.post(`/admin/vendors/${detailData.vendor._id}/message`, {
      title: msgTitle,
      message: msgBody,
    });
    setFeedback(res.data.message);
    setMsgTitle('');
    setMsgBody('');
  };

  const handleUpdateInvoiceStatus = async (invId, paymentStatus) => {
    await api.patch(`/admin/invoices/${invId}/status`, { paymentStatus });
    if (detailData?.vendor?._id) openDetails(detailData.vendor._id);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-violet-600" />
          <h2 className="text-lg font-bold text-slate-900">Admin Vendor Management & Onboarding Approvals</h2>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          Review pending vendor registrations, inspect GST/registration documents, approve or reject onboarding, and govern active supplier accounts.
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-slate-500">Total Vendors</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{summary.total}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-amber-700">Pending Approval</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900">{summary.pending}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-emerald-700">Active</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900">{summary.active}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-rose-700">Rejected</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-900">{summary.rejected}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-100 p-4">
            <p className="text-[11px] font-semibold uppercase text-slate-600">Suspended</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{summary.suspended}</p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {['All', 'PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'SUSPENDED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`rounded-xl px-3 py-1.5 ${
                filterStatus === st ? 'bg-[#0B1120] text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor or owner..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Company & Owner</th>
                  <th className="px-4 py-3">Categories</th>
                  <th className="px-4 py-3">GST / Docs</th>
                  <th className="px-4 py-3">Account Status</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Governance Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((v) => (
                  <tr key={v._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{v.companyName}</p>
                      <p className="text-[11px] text-slate-500">
                        {v.ownerName || v.vendorName} · {v.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {(v.productCategories?.length ? v.productCategories : [v.businessCategory]).slice(0, 3).join(', ')}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-[11px]">{v.gstNumber || 'No GST'}</p>
                      <span className={`text-[10px] font-semibold ${v.documentsComplete ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {v.documentsComplete ? 'Docs Complete' : 'Docs Incomplete'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${acctBadge[v.accountStatus] || acctBadge.ACTIVE}`}>
                        {v.accountStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">{formatDate(v.createdAt)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetails(v._id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          <Eye className="h-3.5 w-3.5" /> Inspect
                        </button>
                        {v.accountStatus === 'PENDING_APPROVAL' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApprove(v._id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(v);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-700"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          </>
                        )}
                        {v.accountStatus === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleSuspend(v._id)}
                            title="Suspend Vendor"
                            className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                        {(v.accountStatus === 'SUSPENDED' || v.accountStatus === 'REJECTED') && (
                          <button
                            type="button"
                            onClick={() => handleReactivate(v._id)}
                            title="Reactivate / Approve"
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Admin Vendor Inspection Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={`Vendor Governance Review · ${detailData?.vendor?.companyName || ''}`}
        maxWidth="max-w-4xl"
      >
        {detailData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="font-bold text-slate-900">Business & Contact Info</p>
                <p className="mt-1">Owner: {detailData.vendor.ownerName || detailData.vendor.vendorName}</p>
                <p>Email: {detailData.vendor.email} · Phone: {detailData.vendor.phone}</p>
                <p>Address: {detailData.vendor.address}</p>
                <p>Brands: {(detailData.vendor.brandsSupplied || []).join(', ') || '—'}</p>
              </div>
              <div>
                <p className="font-bold text-slate-900 flex items-center gap-1">
                  <FileCheck2 className="h-4 w-4 text-blue-600" /> Verification & Documents
                </p>
                <p className="mt-1">GSTIN: {detailData.vendor.gstNumber || 'Not provided'} · PAN: {detailData.vendor.panNumber || '—'}</p>
                <p>GST Doc: {detailData.vendor.verificationDocuments?.gstCertificateUrl || 'Missing'}</p>
                <p>Reg Doc: {detailData.vendor.verificationDocuments?.businessRegistrationUrl || 'Missing'}</p>
                <p>Status: <strong>{detailData.vendor.accountStatus}</strong></p>
              </div>
            </div>

            {detailData.vendor.accountStatus === 'PENDING_APPROVAL' && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleApprove(detailData.vendor._id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" /> Approve Registration
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectTarget(detailData.vendor);
                    setRejectReason('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white"
                >
                  <XCircle className="h-4 w-4" /> Reject Registration
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-slate-400">Orders</p>
                <p className="text-lg font-extrabold">{detailData.orders.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-slate-400">Quotations</p>
                <p className="text-lg font-extrabold">{detailData.quotations.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-slate-400">Invoices</p>
                <p className="text-lg font-extrabold">{detailData.invoices.length}</p>
              </div>
            </div>

            {detailData.invoices.length > 0 && (
              <div>
                <p className="mb-2 font-bold text-slate-900">Vendor Invoices (Admin Payment Status Control)</p>
                <div className="space-y-2">
                  {detailData.invoices.map((inv) => (
                    <div key={inv._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                      <span>
                        <strong>{inv.invoiceNumber}</strong> ({inv.purchaseOrder?.poNumber}) · {formatINR(inv.totalAmount)}
                      </span>
                      <select
                        value={inv.paymentStatus}
                        onChange={(e) => handleUpdateInvoiceStatus(inv._id, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1"
                      >
                        <option>Pending</option>
                        <option>Processing</option>
                        <option>Paid</option>
                        <option>Overdue</option>
                        <option>Failed</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Direct Message to Vendor */}
            <form onSubmit={handleSendMessage} className="space-y-2 border-t border-slate-100 pt-4">
              <p className="font-bold text-slate-900">Send Admin Notification / Message to Vendor</p>
              <input
                required
                value={msgTitle}
                onChange={(e) => setMsgTitle(e.target.value)}
                placeholder="Subject..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
              <div className="flex gap-2">
                <input
                  required
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="Message body..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
                />
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white">
                  <Send className="h-3.5 w-3.5" /> Send
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title={`Reject ${rejectTarget?.companyName}`} maxWidth="max-w-md">
        <form onSubmit={handleReject} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Rejection Reason (visible to vendor) *</label>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Missing GST Certificate or incomplete address verification..."
              className="w-full rounded-xl border border-slate-200 p-3"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white">
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminVendorManagementPage;
