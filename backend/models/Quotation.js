const mongoose = require('mongoose');

const quotationSchema = new mongoose.Schema(
  {
    quotationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: [true, 'Vendor reference is required'],
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isQuotationRequest: {
      type: Boolean,
      default: false,
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ['Electronics', 'Raw Materials', 'Packaging', 'Logistics', 'Office Supplies'],
      required: true,
    },
    specifications: {
      type: String,
      default: '',
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    unitPrice: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: [0, 'Unit price cannot be negative'],
    },
    taxPercent: {
      type: Number,
      default: 18,
      min: 0,
      max: 100,
    },
    deliveryCharges: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    deliveryDays: {
      type: Number,
      required: [true, 'Delivery timeline (days) is required'],
      min: 1,
    },
    warrantyMonths: {
      type: Number,
      default: 12,
      min: 0,
    },
    paymentTerms: {
      type: String,
      default: 'Net 30',
      trim: true,
    },
    validUntil: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    status: {
      type: String,
      enum: [
        'Pending Review',
        'Reviewed',
        'Approved',
        'Rejected',
        'Pending',
        'Submitted',
        'Under Review',
        'Accepted',
        'Expired',
      ],
      default: 'Pending Review',
    },
    documentUrl: {
      type: String,
      default: '',
    },
    comparisonGroup: {
      type: String,
      trim: true,
      default: '',
    },
    extractedFromPdf: {
      type: Boolean,
      default: false,
    },
    extractionMethod: {
      type: String,
      enum: ['manual', 'pdf-text', 'ocr', 'hybrid'],
      default: 'manual',
    },
    pdfFilename: {
      type: String,
      default: '',
    },
    missingFields: {
      type: [String],
      default: [],
    },
    rawExtractedText: {
      type: String,
      default: '',
    },
    recommendationDecision: {
      status: {
        type: String,
        enum: ['None', 'Recommended', 'Approved', 'Rejected', 'Overridden'],
        default: 'None',
      },
      overrideReason: { type: String, default: '' },
      computedScore: { type: Number, default: null },
      decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      decidedAt: { type: Date },
    },
    notes: {
      type: String,
      default: '',
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

quotationSchema.pre('validate', function (next) {
  if (this.quantity != null && this.unitPrice != null) {
    const subtotal = this.quantity * this.unitPrice;
    const tax = subtotal * ((this.taxPercent ?? 18) / 100);
    const shipping = Number(this.deliveryCharges || 0);
    this.totalAmount = Math.round(subtotal + tax + shipping);
  }
  next();
});

quotationSchema.index({ productName: 1, category: 1 });
quotationSchema.index({ vendor: 1, createdAt: -1 });

module.exports = mongoose.model('Quotation', quotationSchema);
