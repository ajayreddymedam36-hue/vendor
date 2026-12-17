import React, { useEffect, useState, useCallback } from 'react';
import { Building2, FileCheck2, Save, Upload, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';

const VendorProfileDocumentsPage = ({ mode = 'profile' }) => {
  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const [form, setForm] = useState({});
  const [docFiles, setDocFiles] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendor/profile');
      const v = res.data.data;
      setVendor(v);
      setForm({
        ownerName: v.ownerName || v.vendorName || '',
        phone: v.phone || '',
        altPhone: v.altPhone || '',
        address: v.address || '',
        city: v.city || '',
        state: v.state || '',
        pinCode: v.pinCode || '',
        country: v.country || 'India',
        productCategories: (v.productCategories || []).join(', '),
        brandsSupplied: (v.brandsSupplied || []).join(', '),
        monthlySupplyCapacity: v.monthlySupplyCapacity || 0,
        minOrderQuantity: v.minOrderQuantity || 1,
        businessDescription: v.businessDescription || '',
        gstNumber: v.gstNumber || '',
        panNumber: v.panNumber || '',
        bankName: v.bankDetails?.bankName || '',
        accountHolder: v.bankDetails?.accountHolder || '',
        accountNumberMasked: v.bankDetails?.accountNumberMasked || '',
        ifscCode: v.bankDetails?.ifscCode || '',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await api.patch('/vendor/profile', {
        ownerName: form.ownerName,
        phone: form.phone,
        altPhone: form.altPhone,
        address: form.address,
        city: form.city,
        state: form.state,
        pinCode: form.pinCode,
        country: form.country,
        productCategories: form.productCategories.split(',').map((s) => s.trim()).filter(Boolean),
        brandsSupplied: form.brandsSupplied.split(',').map((s) => s.trim()).filter(Boolean),
        monthlySupplyCapacity: Number(form.monthlySupplyCapacity),
        minOrderQuantity: Number(form.minOrderQuantity),
        businessDescription: form.businessDescription,
        gstNumber: form.gstNumber,
        panNumber: form.panNumber,
        bankDetails: {
          bankName: form.bankName,
          accountHolder: form.accountHolder,
          accountNumberMasked: form.accountNumberMasked,
          ifscCode: form.ifscCode,
        },
      });
      setMsg('Business profile saved successfully.');
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDocs = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const fd = new FormData();
      Object.entries(docFiles).forEach(([k, f]) => {
        if (f) fd.append(k, f);
      });
      const res = await api.post('/vendor/documents', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMsg(res.data.message);
      setDocFiles({});
      load();
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {mode === 'documents' ? (
              <FileCheck2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <Building2 className="h-5 w-5 text-blue-600" />
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {mode === 'documents' ? 'Verification Documents & Compliance' : `Business Profile · ${vendor.companyName}`}
              </h2>
              <p className="text-xs text-slate-500">
                Changes to verified tax numbers or compliance documents trigger Admin review automatically.
              </p>
            </div>
          </div>
          {vendor.documentsComplete ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Verification Complete
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" /> Missing: {vendor.missingDocuments?.join(', ')}
            </span>
          )}
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      {mode === 'documents' ? (
        <form onSubmit={handleUploadDocs} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              ['gstCertificate', 'GST Certificate', vendor.verificationDocuments?.gstCertificateUrl],
              ['businessRegistration', 'Business Registration Certificate', vendor.verificationDocuments?.businessRegistrationUrl],
              ['panDocument', 'PAN Document', vendor.verificationDocuments?.panDocumentUrl],
              ['otherDocument', 'Other Supporting Document', vendor.verificationDocuments?.otherDocumentUrl],
            ].map(([key, label, current]) => (
              <div key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-bold text-slate-900">{label}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Current: {current ? <span className="font-semibold text-emerald-700">{current}</span> : 'Not uploaded'}
                </p>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setDocFiles({ ...docFiles, [key]: e.target.files[0] })}
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-1.5"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white"
          >
            <Upload className="h-4 w-4" />
            {saving ? 'Uploading...' : 'Upload & Submit for Admin Review'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleSaveProfile} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Owner / Contact Name</label>
              <input value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Primary Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Address</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Product Categories (comma-separated)</label>
              <input value={form.productCategories} onChange={(e) => setForm({ ...form, productCategories: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Brands Supplied</label>
              <input value={form.brandsSupplied} onChange={(e) => setForm({ ...form, brandsSupplied: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">GST Number</label>
              <input value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">PAN Number</label>
              <input value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Bank Name</label>
              <input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">IFSC Code</label>
              <input value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Business Description</label>
              <textarea rows={2} value={form.businessDescription} onChange={(e) => setForm({ ...form, businessDescription: e.target.value })} className="w-full rounded-xl border border-slate-200 p-3" />
            </div>
          </div>

          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Business Profile'}
          </button>
        </form>
      )}
    </div>
  );
};

export default VendorProfileDocumentsPage;
