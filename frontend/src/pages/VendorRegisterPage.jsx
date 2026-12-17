import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, ArrowLeft, Building2, Cpu, FileCheck2, Lock, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';

const ELECTRONICS_CATEGORIES = [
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

const VendorRegisterPage = () => {
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [form, setForm] = useState({
    businessName: '',
    businessType: 'Private Limited',
    ownerName: '',
    businessEmail: '',
    phone: '',
    altPhone: '',
    address: '',
    city: '',
    state: '',
    pinCode: '',
    country: 'India',
    productCategories: ['Laptops', 'Monitors'],
    brandsSupplied: '',
    productsSupplied: '',
    monthlySupplyCapacity: 500,
    minOrderQuantity: 5,
    businessDescription: '',
    gstNumber: '',
    panNumber: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [files, setFiles] = useState({
    gstCertificate: null,
    businessRegistration: null,
    panDocument: null,
    otherDocument: null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const toggleCategory = (cat) => {
    setForm((prev) => ({
      ...prev,
      productCategories: prev.productCategories.includes(cat)
        ? prev.productCategories.filter((c) => c !== cat)
        : [...prev.productCategories, cat],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (form.productCategories.length === 0) {
      setError('Please select at least one electronics product category.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (Array.isArray(v)) fd.append(k, JSON.stringify(v));
        else fd.append(k, v);
      });
      Object.entries(files).forEach(([k, file]) => {
        if (file) fd.append(k, file);
      });

      const res = await api.post('/vendors/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setSession(res.data.token, res.data.user);
      navigate('/vendor/status');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please review your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <header className="bg-[#0B1120] px-6 py-4 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">
                Vendor<span className="text-blue-400">IQ</span> Supplier Onboarding
              </h1>
              <p className="text-[11px] text-slate-400">Vendor Registration & Verification Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* 1. Business Information */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Building2 className="h-4.5 w-4.5 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">1. Business Information</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Business Name *</label>
                <input
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  placeholder="e.g., Nova Electronics Pvt Ltd"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Business Type</label>
                <select
                  value={form.businessType}
                  onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option>Private Limited</option>
                  <option>LLP</option>
                  <option>Partnership</option>
                  <option>Proprietorship</option>
                  <option>Public Limited</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Owner / Director Name *</label>
                <input
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Business Email *</label>
                <input
                  type="email"
                  required
                  value={form.businessEmail}
                  onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Contact Number *</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Alternative Contact</label>
                <input
                  value={form.altPhone}
                  onChange={(e) => setForm({ ...form, altPhone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block font-semibold text-slate-700">Business Address *</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">State</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">PIN Code</label>
                  <input
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Country</label>
                  <input
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Electronics Business Information */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Cpu className="h-4.5 w-4.5 text-violet-600" />
              <h2 className="text-sm font-bold text-slate-900">2. Electronics Business Information</h2>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="mb-2 block font-semibold text-slate-700">Product Categories Supplied *</label>
                <div className="flex flex-wrap gap-2">
                  {ELECTRONICS_CATEGORIES.map((cat) => {
                    const active = form.productCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`rounded-full px-3 py-1.5 font-semibold transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Product Brands Supplied (comma-separated)
                  </label>
                  <input
                    value={form.brandsSupplied}
                    onChange={(e) => setForm({ ...form, brandsSupplied: e.target.value })}
                    placeholder="Dell, HP, Lenovo, Logitech, LG"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Products Supplied (comma-separated)
                  </label>
                  <input
                    value={form.productsSupplied}
                    onChange={(e) => setForm({ ...form, productsSupplied: e.target.value })}
                    placeholder="Enterprise Laptops, 4K Monitors, Gigabit Switches"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Monthly Supply Capacity (Units)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.monthlySupplyCapacity}
                    onChange={(e) => setForm({ ...form, monthlySupplyCapacity: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Minimum Order Quantity (MOQ)</label>
                  <input
                    type="number"
                    min={1}
                    value={form.minOrderQuantity}
                    onChange={(e) => setForm({ ...form, minOrderQuantity: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">Business Description</label>
                  <textarea
                    rows={2}
                    value={form.businessDescription}
                    onChange={(e) => setForm({ ...form, businessDescription: e.target.value })}
                    placeholder="Authorized distributor details, certifications, warehouse locations..."
                    className="w-full rounded-xl border border-slate-200 p-3"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Verification Documents */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileCheck2 className="h-4.5 w-4.5 text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">3. Verification Documents</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">GSTIN Number</label>
                <input
                  value={form.gstNumber}
                  onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
                  placeholder="29AAACA..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">PAN Number</label>
                <input
                  value={form.panNumber}
                  onChange={(e) => setForm({ ...form, panNumber: e.target.value })}
                  placeholder="AAACA..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">GST Certificate (PDF/Image)</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setFiles({ ...files, gstCertificate: e.target.files[0] })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Business Registration Certificate (PDF/Image)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setFiles({ ...files, businessRegistration: e.target.files[0] })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">PAN Document (Optional)</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setFiles({ ...files, panDocument: e.target.files[0] })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Other Supporting Document</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setFiles({ ...files, otherDocument: e.target.files[0] })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                />
              </div>
            </div>
          </div>

          {/* 4. Account Information */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Lock className="h-4.5 w-4.5 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">4. Vendor Portal Account Credentials</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Login Email *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="portal@yourcompany.in"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Confirm Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pb-8">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Submitting Registration...' : 'Submit Vendor Registration'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};

export default VendorRegisterPage;
