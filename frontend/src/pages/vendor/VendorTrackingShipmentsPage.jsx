import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Truck, MapPin, Eye, ExternalLink, Copy, CheckCircle2, Clock } from 'lucide-react';
import api from '../../services/api';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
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

const isRealExternalUrl = (url = '') =>
  /^https?:\/\//i.test(url) && !/example\.(in|com|org)/i.test(url);

const VendorTrackingShipmentsPage = ({ mode = 'tracking' }) => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackingDetails, setTrackingDetails] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [oRes, sRes] = await Promise.all([api.get('/vendor/orders'), api.get('/vendor/shipments')]);
        setOrders(oRes.data.data || []);
        setShipments(sRes.data.data || []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const openTrackingModal = async (orderId, fallbackShipment = null) => {
    setTrackModalOpen(true);
    setTrackingLoading(true);
    setCopiedId(false);
    try {
      const res = await api.get(`/vendor/orders/${orderId}`);
      setTrackingDetails(res.data.data);
    } catch {
      setTrackingDetails(fallbackShipment ? { shipment: fallbackShipment, order: fallbackShipment.purchaseOrder } : null);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCopyTracking = (num) => {
    navigator.clipboard.writeText(num);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  if (loading) return <LoadingSpinner />;

  const activeOrder = trackingDetails?.order;
  const activeShipment = trackingDetails?.shipment;
  const normalizedStatus = activeOrder
    ? ['Approved', 'Ordered'].includes(activeOrder.status)
      ? 'NEW'
      : activeOrder.status === 'Shipped'
        ? 'IN_TRANSIT'
        : activeOrder.status === 'Delivered'
          ? 'DELIVERED'
          : activeOrder.status
    : 'DISPATCHED';
  const currentIdx = TRACKING_STAGES.indexOf(normalizedStatus);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          {mode === 'tracking' ? <MapPin className="h-5 w-5 text-blue-600" /> : <Truck className="h-5 w-5 text-violet-600" />}
          <h2 className="text-lg font-bold text-slate-900">
            {mode === 'tracking' ? 'Live Order Tracking Pipelines' : 'Active & Historical Shipments'}
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {mode === 'tracking'
            ? 'Monitor status progressions across all orders and open any order to advance fulfillment.'
            : 'Courier tracking numbers, dispatch dates, and delivery timelines shared with procurement managers.'}
        </p>
      </div>

      {mode === 'shipments' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Courier</th>
                  <th className="px-4 py-3">Tracking #</th>
                  <th className="px-4 py-3">Dispatch Date</th>
                  <th className="px-4 py-3">Expected Delivery</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shipments.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-slate-900">{s.purchaseOrder?.poNumber || 'PO'}</td>
                    <td className="px-4 py-3">{s.courierName}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-blue-700">{s.trackingNumber}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(s.dispatchDate)}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(s.expectedDeliveryDate)}</td>
                    <td className="px-4 py-3">
                      <Badge className={getStatusBadgeClasses(s.shipmentStatus)}>{s.shipmentStatus}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {s.purchaseOrder?._id && (
                          <button
                            type="button"
                            onClick={() => openTrackingModal(s.purchaseOrder._id, s)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <MapPin className="h-3.5 w-3.5" /> Track Order
                          </button>
                        )}
                        {s.purchaseOrder?._id && (
                          <button
                            type="button"
                            onClick={() => navigate(`/vendor/orders/${s.purchaseOrder._id}`)}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            Order Details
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
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o._id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{o.poNumber}</span>
                  <Badge className={getStatusBadgeClasses(o.status)}>{o.status}</Badge>
                </div>
                <p className="mt-1 text-slate-600">
                  {o.items?.[0]?.productName} (Qty {o.items?.[0]?.quantity}) · {formatINR(o.totalValue)} · Expected{' '}
                  {formatDate(o.expectedDeliveryDate)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openTrackingModal(o._id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-600" /> Quick Track
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/vendor/orders/${o._id}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3.5 py-2 font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Eye className="h-3.5 w-3.5" /> Inspect & Advance Tracking
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* In-App Live Tracking Modal (No broken external new-tab redirect) */}
      <Modal
        open={trackModalOpen}
        onClose={() => setTrackModalOpen(false)}
        title={`Order Tracking · ${activeOrder?.poNumber || ''}`}
        subtitle="Real-time order milestone pipeline and courier dispatch telemetry"
        maxWidth="max-w-3xl"
      >
        {trackingLoading ? (
          <LoadingSpinner label="Loading shipment tracking timeline..." />
        ) : !activeOrder ? (
          <p className="py-6 text-center text-xs text-slate-500">Unable to load tracking details.</p>
        ) : (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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

            {activeShipment ? (
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      Courier: {activeShipment.courierName}
                    </p>
                    <p className="mt-0.5 font-mono text-blue-700">
                      Tracking #: {activeShipment.trackingNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyTracking(activeShipment.trackingNumber)}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    {copiedId ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId ? 'Copied' : 'Copy Tracking #'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
                  <span>Dispatched: {formatDate(activeShipment.dispatchDate)}</span>
                  <span>Expected Delivery: {formatDate(activeShipment.expectedDeliveryDate)}</span>
                  <span>Status: <strong>{activeShipment.shipmentStatus}</strong></span>
                </div>
                {isRealExternalUrl(activeShipment.trackingUrl) && (
                  <a
                    href={activeShipment.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                  >
                    Open External Carrier Portal <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-slate-600">
                No courier shipment added yet. Advance order to <strong>Ready for Dispatch</strong> and attach shipment details on the Order Details page.
              </div>
            )}

            <div>
              <p className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
                <Clock className="h-4 w-4 text-blue-600" /> Status History
              </p>
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {(activeOrder.statusHistory || []).slice().reverse().map((h, i) => (
                  <div key={i} className="border-l-2 border-blue-500 pl-3">
                    <p className="font-bold text-slate-900">
                      {h.previousStatus ? `${h.previousStatus} → ` : ''}
                      {h.newStatus}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {h.updatedByName} · {formatDate(h.timestamp)}
                    </p>
                    {h.remarks && <p className="text-slate-600">{h.remarks}</p>}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setTrackModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrackModalOpen(false);
                  navigate(`/vendor/orders/${activeOrder._id}`);
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
              >
                Open Full Order Page →
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default VendorTrackingShipmentsPage;
