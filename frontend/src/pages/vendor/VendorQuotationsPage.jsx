import React, { useEffect, useState, useCallback } from 'react';
import { FileText, Plus, Edit2, Upload, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDate, formatINR, getStatusBadgeClasses } from '../../utils/formatters';

const emptyQuote = {
  productName: '',
  category: 'Electronics',
  specifications: '',
  quantity: 10,
  unitPrice: '',
  taxPercent: 18,
  deliveryCharges: 0,
  deliveryDays: 5,
  warrantyMonths: 12,
  paymentTerms: 'Net 30',
  validUntil: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  notes: '',
};

const VendorQuotationsPage = () => {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyQuote);
  const [docFile, setDocFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const loadQuotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendor/quotations');
      setQuotations(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuotes();
  }, [loadQuotes]);

  const openSubmitNew = () => {
    setEditing(null);
    setForm(emptyQuote);
    setDocFile(null);
    setModalOpen(true);
  };

  const openRespondOrEdit = (q) => {
    setEditing(q);
    setForm({
      productName: q.productName || '',
      category: q.category || 'Electronics',
      specifications: q.specifications || '',
      quantity: q.quantity || 10,
      unitPrice: q.unitPrice || '',
      taxPercent: q.taxPercent ?? 18,
      deliveryCharges: q.deliveryCharges || 0,
      deliveryDays: q.deliveryDays || 5,
      warrantyMonths: q.warrantyMonths ?? 12,
      paymentTerms: q.paymentTerms || 'Net 30',
      validUntil: q.validUntil ? new Date(q.validUntil).toISOString().split('T')[0] : '',
      notes: q.notes || '',
    });
    setDocFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (docFile) fd.append('document', docFile);

      if (editing) {
        await api.patch(`/vendor/quotations/${editing._id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setMsg(`Quotation ${editing.quotationNumber} submitted/updated.`);
      } else {
        await api.post('/vendor/quotations', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setMsg('New quotation submitted to procurement team.');
      }
      setModalOpen(false);
      await loadQuotes();
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Quotations & Incoming RFQs</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Respond to procurement quotation requests or submit proactive offers with PDF attachments.
          </p>
        </div>
        <button
          type="button"
          onClick={openSubmitNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Submit New Quotation
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Ref #</th>
                <th className="px-4 py-3">Product & Specs</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Unit Price</th>
                <th className="px-4 py-3">Delivery</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotations.map((q) => {
                const editable = !['Accepted', 'Approved', 'Rejected', 'Expired'].includes(q.status);
                return (
                  <tr key={q._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold text-slate-900">
                      {q.quotationNumber}
                      {q.isQuotationRequest && (
                        <span className="mt-1 block text-[10px] font-semibold text-violet-700">RFQ Request</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{q.productName}</p>
                      <p className="line-clamp-1 text-[11px] text-slate-500">{q.specifications}</p>
                    </td>
                    <td className="px-4 py-3.5">{q.quantity}</td>
                    <td className="px-4 py-3.5 font-bold text-slate-900">
                      {q.unitPrice > 0 ? formatINR(q.unitPrice) : <span className="text-amber-600">Awaiting quote</span>}
                    </td>
                    <td className="px-4 py-3.5">{q.deliveryDays} days</td>
                    <td className="px-4 py-3.5 text-slate-500">{formatDate(q.validUntil)}</td>
                    <td className="px-4 py-3.5">
                      <Badge className={getStatusBadgeClasses(q.status)}>{q.status}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => openRespondOrEdit(q)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Edit2 className="h-3.5 w-3.5" /> {q.status === 'Pending' ? 'Submit Quote' : 'Edit'}
                        </button>
                      ) : (
                        <span className="text-slate-400">Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Submit / Update ${editing.quotationNumber}` : 'Submit New Quotation'}
        subtitle="Submitted quotations become immediately available to VendorIQ's Quotation Analysis Agent."
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Product Name *</label>
              <input
                required
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Specifications</label>
              <input
                value={form.specifications}
                onChange={(e) => setForm({ ...form, specifications: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Unit Price (INR ₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">GST %</label>
              <input
                type="number"
                min={0}
                value={form.taxPercent}
                onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Delivery Charges (INR ₹)</label>
              <input
                type="number"
                min={0}
                value={form.deliveryCharges}
                onChange={(e) => setForm({ ...form, deliveryCharges: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Delivery Timeline (Days) *</label>
              <input
                type="number"
                min={1}
                required
                value={form.deliveryDays}
                onChange={(e) => setForm({ ...form, deliveryDays: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Warranty (Months)</label>
              <input
                type="number"
                min={0}
                value={form.warrantyMonths}
                onChange={(e) => setForm({ ...form, warrantyMonths: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Payment Terms</label>
              <input
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Validity Date</label>
              <input
                type="date"
                value={form.validUntil}
                onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <Upload className="h-3.5 w-3.5" /> Attach Quotation PDF (Optional)
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setDocFile(e.target.files[0])}
                className="w-full rounded-xl border border-slate-200 p-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Submitting...' : 'Submit Quotation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default VendorQuotationsPage;
