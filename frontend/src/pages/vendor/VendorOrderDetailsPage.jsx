import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Truck,
  Clock,
  Printer,
  Edit3,
  PackageCheck,
} from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDate, formatINR, getStatusBadgeClasses } from '../../utils/formatters';

const TRACKING_STAGES = [
  'NEW',
  'ACCEPTED',
  'PROCESSING',
  'READY_FOR_DISPATCH',
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERED',
  'COMPLETED',
];

const VendorOrderDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Reject Modal
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Shipment Modal
  const [shipOpen, setShipOpen] = useState(false);
  const [shipForm, setShipForm] = useState({
    courierName: '',
    trackingNumber: '',
    trackingUrl: '',
    expectedDeliveryDate: '',
    notes: '',
  });
  const [shipDoc, setShipDoc] = useState(null);

  // Change Request Modal
  const [crOpen, setCrOpen] = useState(false);
  const [crForm, setCrForm] = useState({ requestedUnitPrice: '', requestedQuantity: '', reason: '' });

  const loadOrder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/vendor/orders/${id}`);
      setDetails(res.data.data);
      const o = res.data.data.order;
      setShipForm((prev) => ({
        ...prev,
        expectedDeliveryDate: o.expectedDeliveryDate
          ? new Date(o.expectedDeliveryDate).toISOString().split('T')[0]
          : '',
      }));
    } catch (err) {
      setErrMsg(err.response?.data?.message || 'Unable to load order.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleAccept = async () => {
    setErrMsg('');
    const res = await api.patch(`/vendor/orders/${id}/accept`, {});
    setActionMsg(res.data.message);
    loadOrder();
  };

  const handleReject = async (e) => {
    e.preventDefault();
    setErrMsg('');
    const res = await api.patch(`/vendor/orders/${id}/reject`, { reason: rejectReason });
    setRejectOpen(false);
    setRejectReason('');
    setActionMsg(res.data.message);
    loadOrder();
  };

  const handleAdvanceStatus = async (nextStatus) => {
    setErrMsg('');
    try {
      const res = await api.patch(`/vendor/orders/${id}/status`, {
        status: nextStatus,
        remarks: `Vendor updated order status to ${nextStatus}`,
      });
      setActionMsg(res.data.message);
      loadOrder();
    } catch (err) {
      setErrMsg(err.response?.data?.message || 'Status update failed.');
    }
  };

  const handleAddShipment = async (e) => {
    e.preventDefault();
    setErrMsg('');
    const fd = new FormData();
    Object.entries(shipForm).forEach(([k, v]) => fd.append(k, v));
    if (shipDoc) fd.append('document', shipDoc);

    const res = await api.post(`/vendor/orders/${id}/shipment`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    setShipOpen(false);
    setActionMsg(res.data.message);
    loadOrder();
  };

  const handleSubmitChangeRequest = async (e) => {
    e.preventDefault();
    const res = await api.post(`/vendor/orders/${id}/change-request`, crForm);
    setCrOpen(false);
    setCrForm({ requestedUnitPrice: '', requestedQuantity: '', reason: '' });
    setActionMsg(res.data.message);
    loadOrder();
  };

  if (loading) return <LoadingSpinner />;
  if (!details) return <div className="rounded-2xl bg-rose-50 p-6 text-xs text-rose-700">{errMsg || 'Order not found.'}</div>;

  const { order, shipment, invoices } = details;
  const isNew = ['NEW', 'Approved', 'Ordered'].includes(order.status);
  const currentIdx = TRACKING_STAGES.indexOf(
    isNew ? 'NEW' : order.status === 'Shipped' ? 'IN_TRANSIT' : order.status === 'Delivered' ? 'DELIVERED' : order.status
  );

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/vendor/orders')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Orders
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="h-3.5 w-3.5" /> Request Price/Qty Change
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-3.5 w-3.5" /> Print PO Document
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {actionMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {errMsg}
        </div>
      )}

      {/* Action Bar by Status */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-extrabold text-slate-900">{order.poNumber}</h2>
            <Badge className={getStatusBadgeClasses(order.status)}>{order.status}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Ordered {formatDate(order.createdAt)} · Expected Delivery {formatDate(order.expectedDeliveryDate)} · Terms: {order.paymentTerms}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isNew && (
            <>
              <button
                type="button"
                onClick={handleAccept}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" /> Accept Order
              </button>
              <button
                type="button"
                onClick={() => setRejectOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-4 w-4" /> Reject Order
              </button>
            </>
          )}
          {order.status === 'ACCEPTED' && (
            <button
              type="button"
              onClick={() => handleAdvanceStatus('PROCESSING')}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Start Processing
            </button>
          )}
          {order.status === 'PROCESSING' && (
            <button
              type="button"
              onClick={() => handleAdvanceStatus('READY_FOR_DISPATCH')}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Mark Ready for Dispatch
            </button>
          )}
          {['READY_FOR_DISPATCH', 'DISPATCHED'].includes(order.status) && (
            <button
              type="button"
              onClick={() => setShipOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Truck className="h-4 w-4" /> Add Shipment Details
            </button>
          )}
          {['DISPATCHED', 'IN_TRANSIT', 'Shipped'].includes(order.status) && (
            <button
              type="button"
              onClick={() => handleAdvanceStatus('DELIVERED')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <PackageCheck className="h-4 w-4" /> Mark Delivered
            </button>
          )}
          {['DELIVERED', 'Delivered'].includes(order.status) && (
            <button
              type="button"
              onClick={() => handleAdvanceStatus('COMPLETED')}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Finalize & Complete Order
            </button>
          )}
        </div>
      </div>

      {/* Visual Order Tracking Pipeline */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-sm font-bold text-slate-900">Order Tracking Timeline</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {TRACKING_STAGES.map((stage, idx) => {
            const done = currentIdx >= idx;
            return (
              <div
                key={stage}
                className={`rounded-xl border p-2.5 text-center text-[10px] font-bold ${
                  done ? 'border-blue-500 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                {stage.replace(/_/g, ' ')}
              </div>
            );
          })}
        </div>
        {order.rejectionReason && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <strong>Rejection Reason:</strong> {order.rejectionReason}
          </p>
        )}
      </div>

      {/* Buyer Info, Line Items & Shipment */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Purchase Order Details & Agreed Pricing</h3>
          <div className="mb-4 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-400">Buyer Organization</p>
              <p className="mt-1 font-bold text-slate-900">{order.createdBy?.company || 'NexaTech Manufacturing'}</p>
              <p className="text-slate-600">Contact: {order.createdBy?.name || 'Procurement Desk'}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-400">Shipping Address</p>
              <p className="mt-1 text-slate-700">{order.shippingAddress}</p>
            </div>
          </div>

          <table className="w-full border border-slate-200 text-left text-xs">
            <thead className="bg-[#0B1120] text-white">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Qty</th>
                <th className="px-3 py-2">Agreed Unit Price</th>
                <th className="px-3 py-2">GST</th>
                <th className="px-3 py-2 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {order.items.map((item, i) => (
                <tr key={i}>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{item.productName}</td>
                  <td className="px-3 py-2.5">{item.category}</td>
                  <td className="px-3 py-2.5">{item.quantity}</td>
                  <td className="px-3 py-2.5">{formatINR(item.unitPrice)}</td>
                  <td className="px-3 py-2.5">{item.taxPercent}%</td>
                  <td className="px-3 py-2.5 text-right font-bold">{formatINR(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 flex flex-col items-end space-y-1 text-xs">
            <p className="text-slate-500">Subtotal: {formatINR(order.subtotal)}</p>
            <p className="text-slate-500">GST: {formatINR(order.taxTotal)}</p>
            <p className="text-base font-extrabold text-slate-900">Grand Total: {formatINR(order.totalValue)}</p>
          </div>

          {/* Delivery Confirmation / Shipment */}
          {shipment && (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/40 p-4 text-xs">
              <p className="font-bold text-slate-900">
                Shipment: {shipment.courierName} · Tracking #{shipment.trackingNumber}
              </p>
              <p className="mt-1 text-slate-600">
                Status: <strong>{shipment.shipmentStatus}</strong> · Dispatched {formatDate(shipment.dispatchDate)}
              </p>
              {shipment.trackingUrl &&
                /^https?:\/\//i.test(shipment.trackingUrl) &&
                !/example\.(in|com|org)/i.test(shipment.trackingUrl) && (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block font-semibold text-blue-600 hover:underline"
                >
                  Open Carrier Tracking →
                </a>
              )}
            </div>
          )}

          {order.deliveryConfirmation?.confirmedAt && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
              <p className="font-bold text-emerald-900">Delivery Confirmation Recorded</p>
              <p className="mt-1 text-emerald-800">
                Confirmed on {formatDate(order.deliveryConfirmation.confirmedAt)} · Received by:{' '}
                {order.deliveryConfirmation.receivedBy}
              </p>
            </div>
          )}
        </div>

        {/* Status History & Change Requests */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Status History</h3>
            </div>
            <div className="max-h-72 space-y-3 overflow-y-auto pr-1 text-xs">
              {(order.statusHistory || []).slice().reverse().map((h, i) => (
                <div key={i} className="border-l-2 border-blue-500 pl-3">
                  <p className="font-bold text-slate-900">
                    {h.previousStatus ? `${h.previousStatus} → ` : ''}
                    {h.newStatus}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {h.updatedByName} · {formatDate(h.timestamp)}
                  </p>
                  {h.remarks && <p className="mt-0.5 text-slate-600">{h.remarks}</p>}
                </div>
              ))}
            </div>
          </div>

          {order.changeRequests?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
              <h3 className="mb-2 font-bold text-slate-900">Change Requests</h3>
              <div className="space-y-2">
                {order.changeRequests.map((cr) => (
                  <div key={cr._id} className="rounded-xl bg-slate-50 p-3">
                    <div className="flex justify-between">
                      <span className="font-bold">{cr.status}</span>
                      <span className="text-slate-400">{formatDate(cr.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-600">{cr.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {invoices?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-xs">
              <h3 className="mb-2 font-bold text-slate-900">Linked Invoices</h3>
              {invoices.map((inv) => (
                <div key={inv._id} className="flex justify-between rounded-xl bg-slate-50 p-2.5">
                  <span className="font-bold">{inv.invoiceNumber}</span>
                  <span>{formatINR(inv.totalAmount)} ({inv.paymentStatus})</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Reject Order Modal */}
      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title="Reject Purchase Order" maxWidth="max-w-md">
        <form onSubmit={handleReject} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Rejection Reason *</label>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain capacity constraint, stock unavailability, or timeline mismatch..."
              className="w-full rounded-xl border border-slate-200 p-3"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white">
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Shipment Modal */}
      <Modal open={shipOpen} onClose={() => setShipOpen(false)} title="Add Shipment & Dispatch Details">
        <form onSubmit={handleAddShipment} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Courier Company *</label>
              <input
                required
                value={shipForm.courierName}
                onChange={(e) => setShipForm({ ...shipForm, courierName: e.target.value })}
                placeholder="BlueDart Express"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Tracking Number *</label>
              <input
                required
                value={shipForm.trackingNumber}
                onChange={(e) => setShipForm({ ...shipForm, trackingNumber: e.target.value })}
                placeholder="BD-8891204"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Tracking URL</label>
              <input
                value={shipForm.trackingUrl}
                onChange={(e) => setShipForm({ ...shipForm, trackingUrl: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Expected Delivery Date</label>
              <input
                type="date"
                value={shipForm.expectedDeliveryDate}
                onChange={(e) => setShipForm({ ...shipForm, expectedDeliveryDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Shipment Waybill / Packing Slip</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setShipDoc(e.target.files[0])}
                className="w-full rounded-xl border border-slate-200 p-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShipOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white">
              Dispatch & Save Tracking
            </button>
          </div>
        </form>
      </Modal>

      {/* Change Request Modal */}
      <Modal
        open={crOpen}
        onClose={() => setCrOpen(false)}
        title="Submit Order Change Request"
        subtitle="Agreed prices and quantities cannot be altered directly by vendors; the Procurement Manager will review your request."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmitChangeRequest} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Proposed Unit Price (₹)</label>
              <input
                type="number"
                value={crForm.requestedUnitPrice}
                onChange={(e) => setCrForm({ ...crForm, requestedUnitPrice: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Proposed Quantity</label>
              <input
                type="number"
                value={crForm.requestedQuantity}
                onChange={(e) => setCrForm({ ...crForm, requestedQuantity: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Justification *</label>
            <textarea
              rows={3}
              required
              value={crForm.reason}
              onChange={(e) => setCrForm({ ...crForm, reason: e.target.value })}
              className="w-full rounded-xl border border-slate-200 p-3"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCrOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white">
              Submit Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default VendorOrderDetailsPage;
