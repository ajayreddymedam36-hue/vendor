import React, { useEffect, useState, useCallback } from 'react';
import {
  Upload,
  FileText,
  Scale,
  AlertTriangle,
  Award,
  Plus,
  Trash2,
  Download,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import api from '../services/api';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatINR, getStatusBadgeClasses } from '../utils/formatters';

const QuotationsPage = () => {
  const [quotations, setQuotations] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);

  // Upload & Extraction state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadVendorId, setUploadVendorId] = useState('');
  const [uploadGroup, setUploadGroup] = useState('');
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [extractedPreview, setExtractedPreview] = useState(null);
  const [uploadError, setUploadError] = useState('');

  // Manual Entry Modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    vendor: '',
    productName: '',
    category: 'Electronics',
    specifications: '',
    quantity: 50,
    unitPrice: 44000,
    taxPercent: 18,
    deliveryDays: 5,
    warrantyMonths: 24,
    paymentTerms: 'Net 30',
    comparisonGroup: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, vRes] = await Promise.all([api.get('/quotations'), api.get('/vendors')]);
      const qList = qRes.data.data || [];
      setQuotations(qList);
      setVendors(vRes.data.data || []);

      // Auto-select the Enterprise Engineering Laptop group for instant side-by-side comparison
      const laptopQuotes = qList.filter((q) => q.productName === 'Enterprise Engineering Laptop');
      if (laptopQuotes.length >= 2) {
        const ids = laptopQuotes.map((q) => q._id);
        setSelectedIds(ids);
        const compRes = await api.post('/quotations/compare', { quotationIds: ids });
        setComparison(compRes.data.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleSelection = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCompareSelected = async (idsOverride = null) => {
    const ids = idsOverride || selectedIds;
    if (ids.length < 2) return;
    setComparing(true);
    try {
      const res = await api.post('/quotations/compare', { quotationIds: ids });
      setComparison(res.data.data);
    } finally {
      setComparing(false);
    }
  };

  const handleUploadExtract = async (e) => {
    e.preventDefault();
    if (!uploadFiles.length) {
      setUploadError('Select a PDF or image quotation file first.');
      return;
    }
    setUploadError('');
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(uploadFiles).forEach((f) => fd.append('files', f));
      if (uploadVendorId) fd.append('vendorId', uploadVendorId);
      if (uploadGroup) fd.append('comparisonGroup', uploadGroup);
      fd.append('saveDirectly', uploadVendorId ? 'true' : 'false');

      const res = await api.post('/quotations/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const first = res.data.data?.[0];
      if (first?.saved) {
        setUploadOpen(false);
        setUploadFiles([]);
        setExtractedPreview(null);
        await loadData();
      } else {
        setExtractedPreview(first);
      }
    } catch (err) {
      setUploadError(err.response?.data?.message || 'PDF extraction failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveExtractedPreview = async () => {
    if (!extractedPreview || !uploadVendorId) {
      setUploadError('Please select the supplier vendor before saving to MongoDB.');
      return;
    }
    setUploading(true);
    try {
      await api.post('/quotations', {
        ...extractedPreview.extracted,
        vendor: uploadVendorId,
        comparisonGroup: uploadGroup || extractedPreview.extracted.productName,
        extractedFromPdf: true,
        extractionMethod: extractedPreview.extractionMethod,
        pdfFilename: extractedPreview.filename,
        rawExtractedText: extractedPreview.rawText?.slice(0, 4000),
      });
      setUploadOpen(false);
      setExtractedPreview(null);
      setUploadFiles([]);
      await loadData();
    } catch (err) {
      setUploadError(err.response?.data?.message || 'Failed to save extracted quotation.');
    } finally {
      setUploading(false);
    }
  };

  const handleManualCreate = async (e) => {
    e.preventDefault();
    await api.post('/quotations', {
      ...manualForm,
      comparisonGroup: manualForm.comparisonGroup || manualForm.productName,
    });
    setManualOpen(false);
    await loadData();
  };

  const handleDelete = async (id) => {
    await api.delete(`/quotations/${id}`);
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    await loadData();
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">AI Quotation Analyzer & Comparison Matrix</h2>
          <p className="text-xs text-slate-500">
            Upload PDF or scanned image quotations, normalize commercial terms, flag missing data, and compare total value beyond unit price.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/quotations/sample-pdf/laptop-a"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Sample PDF
          </a>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" /> Add Manual Quote
          </button>
          <button
            type="button"
            onClick={() => {
              setExtractedPreview(null);
              setUploadError('');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
          >
            <Upload className="h-4 w-4" /> Upload PDF / OCR Quote
          </button>
        </div>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      {comparison && comparison.ranked?.length >= 2 && (
        <div className="rounded-2xl border border-blue-200/80 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Side-by-Side Quotation Comparison ({comparison.ranked.length} Vendors)
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-600">{comparison.explanation}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs">
                <span className="block text-[10px] font-semibold uppercase text-emerald-700">Best Overall</span>
                <span className="font-bold text-emerald-900">
                  {comparison.bestOption?.vendorName} ({comparison.bestOption?.scores.finalScore}/100)
                </span>
              </div>
              <div className="rounded-xl bg-blue-50 px-3 py-2 text-xs">
                <span className="block text-[10px] font-semibold uppercase text-blue-700">Cheapest Bid</span>
                <span className="font-bold text-blue-900">
                  {comparison.cheapestOption?.vendorName} ({formatINR(comparison.cheapestOption?.unitPrice)})
                </span>
              </div>
              <div className="rounded-xl bg-violet-50 px-3 py-2 text-xs">
                <span className="block text-[10px] font-semibold uppercase text-violet-700">Fastest Delivery</span>
                <span className="font-bold text-violet-900">
                  {comparison.fastestOption?.vendorName} ({comparison.fastestOption?.deliveryDays}d)
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B1120] text-white">
                <tr>
                  <th className="px-4 py-3 font-semibold">Parameter</th>
                  {comparison.ranked.map((r) => (
                    <th key={r.quotationId} className="px-4 py-3 font-semibold">
                      <div className="flex items-center gap-1.5">
                        <span>{r.vendorName}</span>
                        {String(r.quotationId) === String(comparison.bestOption?.quotationId) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Award className="h-3 w-3" /> BEST
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Product</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5 font-medium text-slate-900">
                      {r.productName}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Unit Price</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5">
                      <span className="font-bold text-slate-900">{formatINR(r.unitPrice)}</span>
                      {String(r.quotationId) === String(comparison.cheapestOption?.quotationId) && (
                        <span className="ml-1.5 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                          Lowest
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Total (incl. GST)</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5 text-slate-700">
                      {formatINR(r.totalAmount)} ({r.quantity} units)
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Delivery</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5">
                      {r.deliveryDays} days
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Warranty</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5">
                      {r.warrantyMonths >= 12
                        ? `${(r.warrantyMonths / 12).toFixed(r.warrantyMonths % 12 === 0 ? 0 : 1)} year(s)`
                        : `${r.warrantyMonths} months`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Payment Terms</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5">
                      {r.paymentTerms}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Quality / Reliability</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5">
                      Q: <strong>{r.scores.qualityScore}</strong> · R: <strong>{r.scores.reliabilityScore}</strong>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-slate-50 px-4 py-2.5 font-semibold text-slate-700">Missing Info</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-2.5">
                      {r.missingFields?.length ? (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" /> {r.missingFields.join(', ')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr className="bg-blue-50/40">
                  <td className="px-4 py-3 font-bold text-slate-900">VendorIQ Composite Score</td>
                  {comparison.ranked.map((r) => (
                    <td key={r.quotationId} className="px-4 py-3">
                      <span className="text-sm font-extrabold text-blue-700">{r.scores.finalScore} / 100</span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* All Quotations List with Multi-Select Compare */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">All Uploaded & Recorded Quotations ({quotations.length})</h3>
            <p className="text-[11px] text-slate-500">Select 2 or more quotations to run an instant comparison matrix.</p>
          </div>
          <button
            type="button"
            disabled={selectedIds.length < 2 || comparing}
            onClick={() => handleCompareSelected()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-40"
          >
            <Scale className="h-3.5 w-3.5" />
            {comparing ? 'Comparing...' : `Compare Selected (${selectedIds.length})`}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Select</th>
                <th className="px-4 py-3">Quote #</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Unit Price</th>
                <th className="px-4 py-3">Delivery</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotations.map((q) => (
                <tr key={q._id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(q._id)}
                      onChange={() => toggleSelection(q._id)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{q.quotationNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{q.vendor?.companyName || 'Vendor'}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{q.productName}</p>
                    {q.missingFields?.length > 0 && (
                      <span className="text-[10px] font-semibold text-amber-700">
                        Missing: {q.missingFields.join(', ')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{q.quantity}</td>
                  <td className="px-4 py-3 font-bold text-slate-900">{formatINR(q.unitPrice)}</td>
                  <td className="px-4 py-3">{q.deliveryDays} days</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      <FileText className="h-3 w-3" /> {q.extractionMethod || 'manual'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={getStatusBadgeClasses(q.status)}>{q.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(q._id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload & PDF/OCR Extraction Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="AI Quotation PDF / OCR Extractor"
        subtitle="Upload a commercial quotation PDF or scanned image. VendorIQ extracts pricing, delivery, GST, and flags missing fields."
      >
        {uploadError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {uploadError}
          </div>
        )}

        <form onSubmit={handleUploadExtract} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Vendor *</label>
              <select
                required
                value={uploadVendorId}
                onChange={(e) => setUploadVendorId(e.target.value)}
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
              <label className="mb-1 block font-semibold text-slate-700">Comparison Group (Optional)</label>
              <input
                value={uploadGroup}
                onChange={(e) => setUploadGroup(e.target.value)}
                placeholder="e.g. Enterprise Engineering Laptop"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <Upload className="mx-auto h-8 w-8 text-blue-600" />
            <p className="mt-2 font-semibold text-slate-800">Drop PDF or Scanned Quotation Image</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Supports PDF, PNG, JPG, WEBP (Max 10 MB)</p>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setUploadFiles(e.target.files)}
              className="mt-3 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {uploading ? 'Extracting & Saving...' : 'Extract & Save Quotation'}
            </button>
          </div>
        </form>

        {extractedPreview && !extractedPreview.saved && (
          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs">
            <p className="font-bold text-slate-900">Extracted Structured Data Preview:</p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-white p-3 text-[11px]">
              {JSON.stringify(extractedPreview.extracted, null, 2)}
            </pre>
            <button
              type="button"
              onClick={handleSaveExtractedPreview}
              className="mt-3 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white"
            >
              Confirm & Save to MongoDB
            </button>
          </div>
        )}
      </Modal>

      {/* Manual Quotation Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Add Manual Quotation"
        subtitle="Record structured quotation terms directly into MongoDB."
      >
        <form onSubmit={handleManualCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Vendor *</label>
              <select
                required
                value={manualForm.vendor}
                onChange={(e) => setManualForm({ ...manualForm, vendor: e.target.value })}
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
                value={manualForm.category}
                onChange={(e) => setManualForm({ ...manualForm, category: e.target.value })}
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
                value={manualForm.productName}
                onChange={(e) => setManualForm({ ...manualForm, productName: e.target.value })}
                placeholder="Enterprise Engineering Laptop"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={manualForm.quantity}
                onChange={(e) => setManualForm({ ...manualForm, quantity: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Unit Price (INR ₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={manualForm.unitPrice}
                onChange={(e) => setManualForm({ ...manualForm, unitPrice: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Delivery Days *</label>
              <input
                type="number"
                min={1}
                required
                value={manualForm.deliveryDays}
                onChange={(e) => setManualForm({ ...manualForm, deliveryDays: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Warranty (Months)</label>
              <input
                type="number"
                min={0}
                value={manualForm.warrantyMonths}
                onChange={(e) => setManualForm({ ...manualForm, warrantyMonths: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700"
            >
              Save Quotation
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default QuotationsPage;
