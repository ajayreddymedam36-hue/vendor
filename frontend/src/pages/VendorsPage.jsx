import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Building2,
  Edit2,
  Trash2,
  Eye,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import { formatDate, getStatusBadgeClasses, getRiskBadgeClasses } from '../utils/formatters';

const CATEGORIES = ['All', 'Electronics', 'Raw Materials', 'Packaging', 'Logistics', 'Office Supplies'];
const STATUSES = ['All', 'Active', 'Probation', 'Inactive', 'Blacklisted'];

const emptyForm = {
  vendorName: '',
  companyName: '',
  email: '',
  phone: '',
  address: '',
  businessCategory: 'Electronics',
  productsSupplied: '',
  contractExpiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  paymentTerms: 'Net 30',
  qualityRating: 85,
  reliabilityRating: 85,
  deliveryRating: 85,
  status: 'Active',
  missingDocuments: '',
  gstNumber: '',
  notes: '',
};

const VendorsPage = () => {
  const navigate = useNavigate();
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');
  const [sortBy, setSortBy] = useState('performance');

  const [formOpen, setFormOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchVendors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendors', {
        params: { search, category, status, sortBy },
      });
      setVendors(res.data.data || []);
    } catch {
      setVendors([]);
    } finally {
      setLoading(false);
    }
  }, [search, category, status, sortBy]);

  useEffect(() => {
    const t = setTimeout(fetchVendors, 200);
    return () => clearTimeout(t);
  }, [fetchVendors]);

  const openAddModal = () => {
    setEditingVendor(null);
    setForm(emptyForm);
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (v) => {
    setEditingVendor(v);
    setForm({
      vendorName: v.vendorName || '',
      companyName: v.companyName || '',
      email: v.email || '',
      phone: v.phone || '',
      address: v.address || '',
      businessCategory: v.businessCategory || 'Electronics',
      productsSupplied: (v.productsSupplied || []).join(', '),
      contractExpiry: v.contractExpiry ? new Date(v.contractExpiry).toISOString().split('T')[0] : '',
      paymentTerms: v.paymentTerms || 'Net 30',
      qualityRating: v.qualityRating ?? 80,
      reliabilityRating: v.reliabilityRating ?? 80,
      deliveryRating: v.deliveryRating ?? 80,
      status: v.status || 'Active',
      missingDocuments: (v.missingDocuments || []).join(', '),
      gstNumber: v.gstNumber || '',
      notes: v.notes || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingVendor) {
        await api.put(`/vendors/${editingVendor._id}`, form);
      } else {
        await api.post('/vendors', form);
      }
      setFormOpen(false);
      fetchVendors();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save vendor.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/vendors/${deleteTarget._id}`);
      setDeleteTarget(null);
      fetchVendors();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Vendor Directory & Performance Hub</h2>
          <p className="text-xs text-slate-500">
            Manage supplier profiles, compliance documents, contracts, and multi-metric performance ratings.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          Add Vendor
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, product..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-600"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              Category: {c}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-600"
        >
          <option value="performance">Sort: Composite Performance</option>
          <option value="quality">Sort: Quality Rating</option>
          <option value="delivery">Sort: Delivery Rating</option>
          <option value="reliability">Sort: Reliability Rating</option>
          <option value="contractExpiry">Sort: Contract Expiry (Soonest)</option>
          <option value="name">Sort: Company Name (A-Z)</option>
        </select>
      </div>

      {/* Vendor Table */}
      {loading ? (
        <LoadingSpinner />
      ) : vendors.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No vendors match your filters"
          description="Try clearing search keywords or register a new supplier."
          action={
            <button
              type="button"
              onClick={openAddModal}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Add First Vendor
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Company & Contact</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Composite Score</th>
                  <th className="px-4 py-3.5">Q / D / R</th>
                  <th className="px-4 py-3.5">Risk</th>
                  <th className="px-4 py-3.5">Contract Expiry</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((v) => (
                  <tr key={v._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/vendors/${v._id}`)}
                        className="text-left font-bold text-slate-900 hover:text-blue-600"
                      >
                        {v.companyName}
                      </button>
                      <p className="text-[11px] text-slate-500">
                        {v.vendorName} · {v.email}
                      </p>
                      {!v.documentsComplete && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                          <AlertTriangle className="h-3 w-3" /> Missing Docs
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-700">{v.businessCategory}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{v.compositePerformance}/100</span>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${
                              v.compositePerformance >= 85
                                ? 'bg-emerald-500'
                                : v.compositePerformance >= 70
                                  ? 'bg-blue-500'
                                  : 'bg-amber-500'
                            }`}
                            style={{ width: `${v.compositePerformance}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {v.qualityRating} / {v.deliveryRating} / {v.reliabilityRating}
                    </td>
                    <td className="px-4 py-3.5">
                      {v.latestRisk ? (
                        <Badge className={getRiskBadgeClasses(v.latestRisk.riskCategory)}>
                          {v.latestRisk.riskCategory} ({v.latestRisk.riskScore})
                        </Badge>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{formatDate(v.contractExpiry)}</td>
                    <td className="px-4 py-3.5">
                      <Badge className={getStatusBadgeClasses(v.status)}>{v.status}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/vendors/${v._id}`)}
                          title="View Profile"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          title="Edit Vendor"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(v)}
                          title="Delete Vendor"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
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
      )}

      {/* Add / Edit Vendor Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingVendor ? `Edit ${editingVendor.companyName}` : 'Register New Vendor'}
        subtitle="All vendor changes persist immediately in MongoDB."
      >
        {formError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Company Name *</label>
              <input
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Primary Contact Name *</label>
              <input
                required
                value={form.vendorName}
                onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Phone *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Address *</label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Business Category *</label>
              <select
                value={form.businessCategory}
                onChange={(e) => setForm({ ...form, businessCategory: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              >
                {STATUSES.filter((s) => s !== 'All').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Contract Expiry *</label>
              <input
                type="date"
                required
                value={form.contractExpiry}
                onChange={(e) => setForm({ ...form, contractExpiry: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Payment Terms</label>
              <input
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">Products Supplied (comma-separated)</label>
              <input
                value={form.productsSupplied}
                onChange={(e) => setForm({ ...form, productsSupplied: e.target.value })}
                placeholder="Enterprise Engineering Laptop, PCB Controller"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-600"
              />
            </div>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Quality (0-100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.qualityRating}
                  onChange={(e) => setForm({ ...form, qualityRating: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Delivery (0-100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.deliveryRating}
                  onChange={(e) => setForm({ ...form, deliveryRating: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Reliability (0-100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.reliabilityRating}
                  onChange={(e) => setForm({ ...form, reliabilityRating: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-slate-700">
                Missing Compliance Documents (leave empty if complete)
              </label>
              <input
                value={form.missingDocuments}
                onChange={(e) => setForm({ ...form, missingDocuments: e.target.value })}
                placeholder="e.g., ISO Quality Audit, GST Certificate"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Saving...' : editingVendor ? 'Save Changes' : 'Create Vendor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Vendor Deletion"
        maxWidth="max-w-md"
      >
        <p className="text-xs leading-relaxed text-slate-600">
          Are you sure you want to delete <strong>{deleteTarget?.companyName}</strong>? This will also remove linked quotations, purchase orders, performance records, and risk assessments.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            {deleting ? 'Deleting...' : 'Delete Vendor'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default VendorsPage;
