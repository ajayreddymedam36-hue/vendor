import React, { useEffect, useState, useCallback } from 'react';
import {
  ClipboardList,
  Plus,
  Eye,
  CheckCircle2,
  Truck,
  Printer,
  Trash2,
} from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDate, formatINR, getStatusBadgeClasses } from '../utils/formatters';

const PO_STATUSES = [
  'All',
  'Draft',
  'Pending Approval',
  'Approved',
  'Ordered',
  'Shipped',
  'Delivered',
  'Delayed',
  'Cancelled',
];

const PurchaseOrdersPage = () => {
  const [pos, setPos] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    vendor: '',
    productName: '',
    category: 'Electronics',
    quantity: 10,
    unitPrice: 15000,
    taxPercent: 18,
    expectedDeliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    notes: '',
  });

  const [viewPO, setViewPO] = useState(null);
  const [statusModalPO, setStatusModalPO] = useState(null);
  const [newStatus, setNewStatus] = useState('Approved');
  const [qualityOnDelivery, setQualityOnDelivery] = useState(90);

  const loadPOs = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, vRes] = await Promise.all([
        api.get('/purchase-orders', { params: { status: statusFilter } }),
        api.get('/vendors'),
      ]);
      setPos(poRes.data.data || []);
      setVendors(vRes.data.data || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadPOs();
  }, [loadPOs]);

  const handleCreatePO = async (e) => {
    e.preventDefault();
    await api.post('/purchase-orders', {
      vendor: form.vendor,
      items: [
        {
          productName: form.productName,
          category: form.category,
          quantity: Number(form.quantity),
          unitPrice: Number(form.unitPrice),
          taxPercent: Number(form.taxPercent),
        },
      ],
      expectedDeliveryDate: form.expectedDeliveryDate,
      notes: form.notes,
      status: 'Pending Approval',
    });
    setCreateOpen(false);
    loadPOs();
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusModalPO) return;
    await api.patch(`/purchase-orders/${statusModalPO._id}/status`, {
      status: newStatus,
      qualityRatingOnDelivery: Number(qualityOnDelivery),
    });
    setStatusModalPO(null);
    loadPOs();
  };

  const handleDeletePO = async (id) => {
    await api.delete(`/purchase-orders/${id}`);
    loadPOs();
  };

  const calculatedOrderValue = Math.round(
    (Number(form.quantity) || 0) *
      (Number(form.unitPrice) || 0) *
      (1 + (Number(form.taxPercent) || 0) / 100)
  );

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Purchase Order Management</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Human-approved procurement orders. Recording delivery automatically logs vendor performance & SLA compliance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
          >
            {PO_STATUSES.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> Create Purchase Order
          </button>
        </div>
      </div>

      {/* PO Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">PO Number</th>
                <th className="px-4 py-3.5">Vendor</th>
                <th className="px-4 py-3.5">Items</th>
                <th className="px-4 py-3.5">Total Value</th>
                <th className="px-4 py-3.5">Expected Delivery</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pos.map((po) => (
                <tr key={po._id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-bold text-slate-900">{po.poNumber}</td>
                  <td className="px-4 py-3.5 font-medium text-slate-700">{po.vendor?.companyName || 'Vendor'}</td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {po.items.map((i) => `${i.productName} (${i.quantity})`).join(', ')}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-slate-900">{formatINR(po.totalValue)}</td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {formatDate(po.expectedDeliveryDate)}
                    {po.deliveryDelayDays > 0 && (
                      <span className="ml-1.5 text-[10px] font-bold text-rose-600">
                        (+{po.deliveryDelayDays}d late)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge className={getStatusBadgeClasses(po.status)}>{po.status}</Badge>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewPO(po)}
                        title="View PO Document"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusModalPO(po);
                          setNewStatus(po.status === 'Pending Approval' ? 'Approved' : 'Delivered');
                        }}
                        title="Update Status / Delivery"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600"
                      >
                        <Truck className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePO(po._id)}
                        title="Delete PO"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create PO Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Purchase Order"
        subtitle="New purchase orders enter Pending Approval for authorized sign-off."
      >
        <form onSubmit={handleCreatePO} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Vendor *</label>
              <select
                required
                value={form.vendor}
                onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="">Select vendor...</option>
                {vendors.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.companyName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="Electronics">Electronics</option>
                <option value="Raw Materials">Raw Materials</option>
                <option value="Packaging">Packaging</option>
                <option value="Logistics">Logistics</option>
                <option value="Office Supplies">Office Supplies</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Product Name *</label>
              <input
                required
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                placeholder="e.g., Enterprise Engineering Laptop"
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
              <label className="mb-1 block font-semibold text-slate-700">Expected Delivery Date *</label>
              <input
                type="date"
                required
                value={form.expectedDeliveryDate}
                onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 text-right">
            <span className="text-slate-500">Calculated Total (incl. GST): </span>
            <strong className="text-base text-slate-900">{formatINR(calculatedOrderValue)}</strong>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white">
              Submit PO for Approval
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Status Modal */}
      <Modal
        open={Boolean(statusModalPO)}
        onClose={() => setStatusModalPO(null)}
        title={`Update Status · ${statusModalPO?.poNumber}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">PO Status</label>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              {PO_STATUSES.filter((s) => s !== 'All').map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          {(newStatus === 'Delivered' || newStatus === 'Delayed') && (
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Received Quality Score (0-100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={qualityOnDelivery}
                onChange={(e) => setQualityOnDelivery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Auto-records a PerformanceRecord and updates vendor on-time delivery metrics.
              </p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStatusModalPO(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white"
            >
              <CheckCircle2 className="h-4 w-4" /> Save Status
            </button>
          </div>
        </form>
      </Modal>

      {/* Professional Printable PO Document View */}
      <Modal
        open={Boolean(viewPO)}
        onClose={() => setViewPO(null)}
        title={`Purchase Order · ${viewPO?.poNumber}`}
        maxWidth="max-w-3xl"
      >
        {viewPO && (
          <div className="space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">PURCHASE ORDER</h3>
                <p className="font-semibold text-blue-600">{viewPO.poNumber}</p>
                <p className="mt-1 text-slate-500">Buyer: NexaTech Manufacturing Pvt. Ltd.</p>
                <p className="text-slate-500">{viewPO.shippingAddress}</p>
              </div>
              <div className="text-right">
                <Badge className={getStatusBadgeClasses(viewPO.status)}>{viewPO.status}</Badge>
                <p className="mt-2 text-slate-500">Issued: {formatDate(viewPO.createdAt)}</p>
                <p className="text-slate-500">Expected Delivery: {formatDate(viewPO.expectedDeliveryDate)}</p>
                <p className="text-slate-500">Payment Terms: {viewPO.paymentTerms}</p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-[11px] font-semibold uppercase text-slate-400">Supplier Details</p>
              <p className="mt-1 text-sm font-bold text-slate-900">{viewPO.vendor?.companyName}</p>
              <p className="text-slate-600">
                Attn: {viewPO.vendor?.vendorName} · {viewPO.vendor?.email} · {viewPO.vendor?.phone}
              </p>
              <p className="text-slate-500">{viewPO.vendor?.address}</p>
            </div>

            <table className="w-full border border-slate-200 text-left">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Unit Price</th>
                  <th className="px-3 py-2">GST</th>
                  <th className="px-3 py-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {viewPO.items.map((item, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{item.productName}</td>
                    <td className="px-3 py-2.5">{item.quantity}</td>
                    <td className="px-3 py-2.5">{formatINR(item.unitPrice)}</td>
                    <td className="px-3 py-2.5">{item.taxPercent}%</td>
                    <td className="px-3 py-2.5 text-right font-bold">{formatINR(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-col items-end space-y-1">
              <p className="text-slate-600">Subtotal: {formatINR(viewPO.subtotal)}</p>
              <p className="text-slate-600">Total GST: {formatINR(viewPO.taxTotal)}</p>
              <p className="text-base font-extrabold text-slate-900">Grand Total: {formatINR(viewPO.totalValue)}</p>
            </div>

            <div className="no-print flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white"
              >
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default PurchaseOrdersPage;
