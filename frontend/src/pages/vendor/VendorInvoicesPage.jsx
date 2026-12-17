import React, { useEffect, useState, useCallback } from 'react';
import { Receipt, Plus } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDate, formatINR } from '../../utils/formatters';

const paymentStyle = {
  Paid: 'bg-emerald-100 text-emerald-800',
  Processing: 'bg-blue-100 text-blue-800',
  Pending: 'bg-amber-100 text-amber-800',
  Overdue: 'bg-rose-100 text-rose-800',
  Failed: 'bg-rose-100 text-rose-800',
};

const VendorInvoicesPage = () => {
  const [invoices, setInvoices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    purchaseOrderId: '',
    invoiceNumber: '',
    invoiceAmount: '',
    taxAmount: 0,
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    paymentMethod: 'NEFT / RTGS',
  });
  const [docFile, setDocFile] = useState(null);
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, ordRes] = await Promise.all([api.get('/vendor/invoices'), api.get('/vendor/orders')]);
      setInvoices(invRes.data.data || []);
      const eligible = (ordRes.data.data || []).filter(
        (o) => !['NEW', 'Approved', 'Ordered', 'REJECTED', 'CANCELLED', 'Cancelled'].includes(o.status)
      );
      setOrders(eligible);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectOrder = (poId) => {
    const o = orders.find((x) => x._id === poId);
    setForm((prev) => ({
      ...prev,
      purchaseOrderId: poId,
      invoiceAmount: o ? o.subtotal : '',
      taxAmount: o ? o.taxTotal : 0,
    }));
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (docFile) fd.append('document', docFile);

      await api.post('/vendor/invoices', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setModalOpen(false);
      loadData();
    } catch (error) {
      setErr(error.response?.data?.message || 'Failed to upload invoice.');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Invoices & Payments</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Track settlement status and raise invoices against accepted/fulfilled purchase orders.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErr('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Upload Invoice
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Invoice ID</th>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Invoice Date</th>
                <th className="px-4 py-3">Subtotal</th>
                <th className="px-4 py-3">Tax</th>
                <th className="px-4 py-3">Total Amount</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Payment Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv._id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-bold text-slate-900">{inv.invoiceNumber}</td>
                  <td className="px-4 py-3 font-semibold text-blue-700">{inv.purchaseOrder?.poNumber || 'PO'}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                  <td className="px-4 py-3">{formatINR(inv.invoiceAmount)}</td>
                  <td className="px-4 py-3">{formatINR(inv.taxAmount)}</td>
                  <td className="px-4 py-3 font-bold text-slate-900">{formatINR(inv.totalAmount)}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(inv.dueDate)}</td>
                  <td className="px-4 py-3 text-slate-600">{inv.paymentMethod}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${paymentStyle[inv.paymentStatus]}`}>
                      {inv.paymentStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Invoice Against Order">
        {err && <div className="mb-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{err}</div>}
        <form onSubmit={handleUpload} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Eligible Purchase Order *</label>
            <select
              required
              value={form.purchaseOrderId}
              onChange={(e) => handleSelectOrder(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              <option value="">Select accepted/fulfilled PO...</option>
              {orders.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.poNumber} · {o.items?.[0]?.productName} ({formatINR(o.totalValue)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Invoice Number</label>
              <input
                value={form.invoiceNumber}
                onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Subtotal Amount (₹) *</label>
              <input
                type="number"
                required
                value={form.invoiceAmount}
                onChange={(e) => setForm({ ...form, invoiceAmount: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">GST / Tax (₹)</label>
              <input
                type="number"
                value={form.taxAmount}
                onChange={(e) => setForm({ ...form, taxAmount: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Invoice PDF / Scan</label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setDocFile(e.target.files[0])}
              className="w-full rounded-xl border border-slate-200 p-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white">
              Submit Invoice
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default VendorInvoicesPage;
