import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Eye, ClipboardList } from 'lucide-react';
import api from '../../services/api';
import Badge from '../../components/ui/Badge';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import EmptyState from '../../components/ui/EmptyState';
import { formatDate, formatINR, getStatusBadgeClasses } from '../../utils/formatters';

const FILTERS = ['All', 'New', 'Accepted', 'Processing', 'Dispatched', 'In Transit', 'Delivered', 'Cancelled'];

const VendorOrdersPage = ({ defaultFilter = 'All' }) => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState(defaultFilter);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setStatus(defaultFilter);
  }, [defaultFilter]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendor/orders', { params: { status, search, sortBy } });
      setOrders(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }, [status, search, sortBy]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 200);
    return () => clearTimeout(t);
  }, [loadOrders]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {defaultFilter === 'New' ? 'New Incoming Purchase Orders' : 'My Purchase Orders'}
        </h2>
        <p className="text-xs text-slate-500">
          Review incoming orders, accept or reject with reason, progress fulfillment, and manage dispatch tracking.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatus(f)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                status === f
                  ? 'bg-[#0B1120] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Order ID, Product Name, or Status..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-600"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="newest">Sort: Newest Orders</option>
            <option value="deliveryAsc">Sort: Expected Delivery (Soonest)</option>
            <option value="amountDesc">Sort: Highest Amount</option>
            <option value="amountAsc">Sort: Lowest Amount</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No orders match this filter"
          description="Try switching order status filters or clearing your search query."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Order ID</th>
                  <th className="px-4 py-3.5">Product Name</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Qty</th>
                  <th className="px-4 py-3.5">Unit Price</th>
                  <th className="px-4 py-3.5">Total Amount</th>
                  <th className="px-4 py-3.5">Order Date</th>
                  <th className="px-4 py-3.5">Expected Delivery</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => {
                  const item = o.items?.[0] || {};
                  return (
                    <tr key={o._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-bold text-slate-900">{o.poNumber}</td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">{item.productName}</td>
                      <td className="px-4 py-3.5 text-slate-600">{item.category}</td>
                      <td className="px-4 py-3.5">{item.quantity}</td>
                      <td className="px-4 py-3.5">{formatINR(item.unitPrice)}</td>
                      <td className="px-4 py-3.5 font-bold text-slate-900">{formatINR(o.totalValue)}</td>
                      <td className="px-4 py-3.5 text-slate-500">{formatDate(o.createdAt)}</td>
                      <td className="px-4 py-3.5 text-slate-600">{formatDate(o.expectedDeliveryDate)}</td>
                      <td className="px-4 py-3.5">
                        <Badge className={getStatusBadgeClasses(o.status)}>{o.status}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/vendor/orders/${o._id}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default VendorOrdersPage;
