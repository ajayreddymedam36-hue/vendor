const mongoose = require('mongoose');

const poItemSchema = new mongoose.Schema(
  {
    productName: { type: String, required: true, trim: true },
    category: { type: String, default: 'Electronics' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    taxPercent: { type: Number, default: 18, min: 0 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false }
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: {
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
    quotation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quotation',
      default: null,
    },
    items: {
      type: [poItemSchema],
      validate: [(arr) => arr.length > 0, 'At least one line item is required'],
    },
    subtotal: { type: Number, required: true, default: 0 },
    taxTotal: { type: Number, required: true, default: 0 },
    totalValue: { type: Number, required: true, default: 0 },
    expectedDeliveryDate: {
      type: Date,
      required: [true, 'Expected delivery date is required'],
    },
    actualDeliveryDate: {
      type: Date,
      default: null,
    },
    deliveryDelayDays: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: [
        'Draft',
        'Pending Approval',
        'Approved',
        'Ordered',
        'Shipped',
        'Delivered',
        'Delayed',
        'Cancelled',
        'NEW',
        'ACCEPTED',
        'PROCESSING',
        'READY_FOR_DISPATCH',
        'DISPATCHED',
        'IN_TRANSIT',
        'DELIVERED',
        'COMPLETED',
        'REJECTED',
        'CANCELLED',
        'DELAYED',
      ],
      default: 'Pending Approval',
    },
    statusHistory: {
      type: [
        {
          previousStatus: { type: String, default: '' },
          newStatus: { type: String, required: true },
          updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          updatedByName: { type: String, default: 'System' },
          updatedByRole: { type: String, default: '' },
          timestamp: { type: Date, default: Date.now },
          remarks: { type: String, default: '' },
          documentUrl: { type: String, default: '' },
        },
      ],
      default: [],
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    changeRequests: {
      type: [
        {
          requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          requestedUnitPrice: { type: Number, default: null },
          requestedQuantity: { type: Number, default: null },
          reason: { type: String, required: true },
          status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
          reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          reviewNotes: { type: String, default: '' },
          reviewedAt: { type: Date, default: null },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    deliveryConfirmation: {
      confirmedAt: { type: Date, default: null },
      receivedBy: { type: String, default: '' },
      remarks: { type: String, default: '' },
      documentUrl: { type: String, default: '' },
    },
    poDocumentUrl: {
      type: String,
      default: '',
    },
    paymentTerms: {
      type: String,
      default: 'Net 30',
    },
    shippingAddress: {
      type: String,
      default: 'NexaTech Manufacturing Plant 2, Peenya Industrial Area, Bengaluru 560058',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvalNotes: {
      type: String,
      default: '',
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

purchaseOrderSchema.pre('validate', function (next) {
  if (Array.isArray(this.items) && this.items.length > 0) {
    let subtotal = 0;
    let taxTotal = 0;
    this.items = this.items.map((item) => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      const taxPct = Number(item.taxPercent ?? 18);
      const base = qty * price;
      const tax = base * (taxPct / 100);
      subtotal += base;
      taxTotal += tax;
      return {
        ...item,
        lineTotal: Math.round(base + tax),
      };
    });
    this.subtotal = Math.round(subtotal);
    this.taxTotal = Math.round(taxTotal);
    this.totalValue = Math.round(subtotal + taxTotal);
  }
  next();
});

purchaseOrderSchema.index({ vendor: 1, status: 1 });
purchaseOrderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
