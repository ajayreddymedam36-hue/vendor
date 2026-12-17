import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, XCircle, CheckCircle2, LogOut, RefreshCw, Send } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from '../components/ui/LoadingSpinner';

const VendorStatusPage = () => {
  const { logout, updateUser, user } = useAuth();
  const navigate = useNavigate();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [gstFile, setGstFile] = useState(null);
  const [regFile, setRegFile] = useState(null);
  const [resubmitting, setResubmitting] = useState(false);
  const [msg, setMsg] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendors/registration-status');
      const d = res.data.data;
      setStatusData(d);
      setPhone(d.vendor?.phone || '');
      setAddress(d.vendor?.address || '');
      setGstNumber(d.vendor?.gstNumber || '');

      if (d.accountStatus === 'ACTIVE' && d.verificationStatus === 'APPROVED') {
        updateUser({ ...user, accountStatus: 'ACTIVE', rejectionReason: '' });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleResubmit = async (e) => {
    e.preventDefault();
    setResubmitting(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('phone', phone);
      fd.append('address', address);
      fd.append('gstNumber', gstNumber);
      if (gstFile) fd.append('gstCertificate', gstFile);
      if (regFile) fd.append('businessRegistration', regFile);

      const res = await api.put('/vendors/registration-resubmit', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMsg(res.data.message);
      await loadStatus();
    } finally {
      setResubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Checking vendor verification status..." />;

  const acct = statusData?.accountStatus || 'PENDING_APPROVAL';
  const vendor = statusData?.vendor;

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold text-slate-900">Vendor Registration Verification Status</h1>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadStatus}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {acct === 'ACTIVE' ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h2 className="mt-3 text-lg font-bold text-slate-900">Registration Approved!</h2>
              <p className="mt-1 text-xs text-slate-600">
                Your supplier account for <strong>{vendor?.companyName}</strong> is active.
              </p>
              <button
                type="button"
                onClick={() => navigate('/vendor/dashboard')}
                className="mt-4 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white"
              >
                Enter Vendor Dashboard →
              </button>
            </div>
          ) : acct === 'REJECTED' ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                <div className="flex items-center gap-2 text-rose-800">
                  <XCircle className="h-5 w-5" />
                  <h2 className="text-sm font-bold">Registration Rejected by Admin</h2>
                </div>
                <p className="mt-2 text-xs text-rose-700">
                  <strong>Reason:</strong> {statusData?.rejectionReason || 'Please update your documents and resubmit.'}
                </p>
              </div>

              {msg && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
                  {msg}
                </div>
              )}

              <form onSubmit={handleResubmit} className="space-y-4 text-xs">
                <h3 className="font-bold text-slate-900">Update Information & Resubmit</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Contact Phone</label>
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">GSTIN Number</label>
                    <input
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-slate-700">Business Address</label>
                    <input
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Updated GST Certificate</label>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) => setGstFile(e.target.files[0])}
                      className="w-full rounded-xl border border-slate-200 p-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Updated Business Registration</label>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) => setRegFile(e.target.files[0])}
                      className="w-full rounded-xl border border-slate-200 p-2"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={resubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                  {resubmitting ? 'Resubmitting...' : 'Resubmit for Approval'}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <Clock className="mx-auto h-12 w-12 text-amber-500" />
              <h2 className="text-lg font-bold text-slate-900">Registration Pending Admin Approval</h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Thank you for registering <strong>{vendor?.companyName}</strong>. An administrator is reviewing your business profile and verification documents. Access to the Vendor Dashboard is unlocked automatically once approved.
              </p>
              <div className="rounded-xl bg-slate-50 p-4 text-left text-xs text-slate-600">
                <p><strong>Company:</strong> {vendor?.companyName}</p>
                <p><strong>Owner:</strong> {vendor?.ownerName || vendor?.vendorName}</p>
                <p><strong>Categories:</strong> {(vendor?.productCategories || []).join(', ') || 'Electronics'}</p>
                <p><strong>Status:</strong> <span className="font-bold text-amber-700">{acct}</span></p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VendorStatusPage;
