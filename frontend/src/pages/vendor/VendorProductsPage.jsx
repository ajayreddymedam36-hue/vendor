import React, { useEffect, useState, useCallback } from 'react';
import { Package, Plus, Edit2, Trash2, Search } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatINR } from '../../utils/formatters';

const CATEGORIES = [
  'Laptops',
  'Desktops',
  'Monitors',
  'Keyboards and Mice',
  'Printers',
  'Computer Accessories',
  'Mobile Phones',
  'Networking Equipment',
  'Electronic Components',
  'Other Electronics',
];

const emptyProd = {
  productName: '',
  sku: '',
  category: 'Laptops',
  brand: '',
  description: '',
  availableQuantity: 50,
  unitPrice: '',
  minOrderQuantity: 5,
  estimatedDeliveryDays: 5,
};

const stockBadge = {
  'In Stock': 'bg-emerald-100 text-emerald-800',
  'Low Stock': 'bg-amber-100 text-amber-800',
  'Out of Stock': 'bg-rose-100 text-rose-800',
};

const VendorProductsPage = () => {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyProd);
  const [imgFile, setImgFile] = useState(null);
  const [err, setErr] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendor/products', { params: { search, stockStatus: stockFilter } });
      setProducts(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }, [search, stockFilter]);

  useEffect(() => {
    const t = setTimeout(loadProducts, 200);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyProd);
    setImgFile(null);
    setErr('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      productName: p.productName,
      sku: p.sku,
      category: p.category,
      brand: p.brand,
      description: p.description || '',
      availableQuantity: p.availableQuantity,
      unitPrice: p.unitPrice,
      minOrderQuantity: p.minOrderQuantity,
      estimatedDeliveryDays: p.estimatedDeliveryDays,
    });
    setImgFile(null);
    setErr('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (imgFile) fd.append('image', imgFile);

      if (editing) {
        await api.patch(`/vendor/products/${editing._id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        await api.post('/vendor/products', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }
      setModalOpen(false);
      loadProducts();
    } catch (error) {
      setErr(error.response?.data?.message || 'Failed to save product.');
    }
  };

  const handleDelete = async (id) => {
    await api.delete(`/vendor/products/${id}`);
    loadProducts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Products & Inventory Catalog</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Manage your own electronics SKUs, pricing, MOQs, stock levels, and estimated lead times.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Add Product
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU, or brand..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="All">Stock: All</option>
          <option value="In Stock">In Stock</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Out of Stock">Out of Stock</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Brand</th>
                  <th className="px-4 py-3">Available Qty</th>
                  <th className="px-4 py-3">Unit Price</th>
                  <th className="px-4 py-3">MOQ</th>
                  <th className="px-4 py-3">Stock Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.productName}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{p.sku}</td>
                    <td className="px-4 py-3">{p.category}</td>
                    <td className="px-4 py-3">{p.brand}</td>
                    <td className="px-4 py-3 font-bold">{p.availableQuantity}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatINR(p.unitPrice)}</td>
                    <td className="px-4 py-3">{p.minOrderQuantity}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${stockBadge[p.stockStatus]}`}>
                        {p.stockStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p._id)}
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
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Product' : 'Add New Product'}>
        {err && <div className="mb-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{err}</div>}
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Product Name *</label>
              <input
                required
                value={form.productName}
                onChange={(e) => setForm({ ...form, productName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">SKU *</label>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Brand *</label>
              <input
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Available Quantity *</label>
              <input
                type="number"
                min={0}
                required
                value={form.availableQuantity}
                onChange={(e) => setForm({ ...form, availableQuantity: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Unit Price (INR ₹) *</label>
              <input
                type="number"
                min={0}
                required
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Min Order Qty</label>
              <input
                type="number"
                min={1}
                value={form.minOrderQuantity}
                onChange={(e) => setForm({ ...form, minOrderQuantity: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Estimated Delivery (Days)</label>
              <input
                type="number"
                min={1}
                value={form.estimatedDeliveryDays}
                onChange={(e) => setForm({ ...form, estimatedDeliveryDays: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold">Product Image (Optional)</label>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                onChange={(e) => setImgFile(e.target.files[0])}
                className="w-full rounded-xl border border-slate-200 p-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white">
              Save Product
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default VendorProductsPage;
